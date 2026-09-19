package com.getit.common.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.error.GlobalExceptionHandler;
import com.getit.common.page.CursorCodec;
import com.getit.common.page.CursorPage;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.page.CursorPageRequestResolver;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

/**
 * 오류 응답과 목록 파라미터의 HTTP 계약.
 *
 * <p>상태코드 규율의 정본은 escrow-order-requirements.md §1.2, 본문 형태는
 * rest-api-convention.md §7.1이다. 세 영역이 각자 구현하기 전에 이 경계를 한 번 못박아 둔다.
 *
 * <p>특히 {@code limit}의 422와 {@code cursor}의 400이 갈리는 지점을 검증한다.
 * 둘 다 목록 파라미터지만 전자는 "스키마에 있는 필드의 허용되지 않는 값"이고
 * 후자는 서버가 발급하지 않은 형식이라 성격이 다르다.
 */
class ErrorContractTest {

    private final MockMvc mockMvc = MockMvcBuilders
            .standaloneSetup(new ProbeController())
            .setControllerAdvice(new GlobalExceptionHandler())
            .setCustomArgumentResolvers(new CursorPageRequestResolver(
                    new CursorCodec(JsonMapper.builder().build())))
            .build();

    // ---- 목록 파라미터 ---------------------------------------------------

    @Test
    @DisplayName("limit을 생략하면 기본 20이다")
    void defaultLimit() throws Exception {
        mockMvc.perform(get("/probe/list"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0]").value("limit=20"));
    }

    @Test
    @DisplayName("limit 100은 허용된다")
    void maxLimit() throws Exception {
        mockMvc.perform(get("/probe/list").param("limit", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0]").value("limit=100"));
    }

    @Test
    @DisplayName("limit이 100을 넘으면 422이고 fieldErrors를 채운다")
    void limitTooLarge() throws Exception {
        mockMvc.perform(get("/probe/list").param("limit", "101"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("limit"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("LIMIT_OUT_OF_RANGE"));
    }

    @Test
    @DisplayName("limit이 정수가 아니면 400이 아니라 422다")
    void limitNotAnInteger() throws Exception {
        mockMvc.perform(get("/probe/list").param("limit", "스무개"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("LIMIT_NOT_AN_INTEGER"));
    }

    @Test
    @DisplayName("해석할 수 없는 cursor는 422가 아니라 400이다")
    void malformedCursor() throws Exception {
        mockMvc.perform(get("/probe/list").param("cursor", "!!!garbage!!!"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"))
                .andExpect(jsonPath("$.fieldErrors").isEmpty());
    }

    // ---- 오류 본문 형태 --------------------------------------------------

    @Test
    @DisplayName("오류 본문은 언제나 code·message·fieldErrors 세 필드다")
    void errorShape() throws Exception {
        mockMvc.perform(get("/probe/forbidden"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                // 값 검증 실패가 아닌 오류에서 fieldErrors는 null이 아니라 빈 배열이다.
                .andExpect(jsonPath("$.fieldErrors").isArray())
                .andExpect(jsonPath("$.fieldErrors").isEmpty());
    }

    @Test
    @DisplayName("영역별 도메인 오류코드도 같은 형태로 나간다")
    void domainErrorCode() throws Exception {
        mockMvc.perform(get("/probe/domain"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LISTING_NOT_AVAILABLE"))
                .andExpect(jsonPath("$.fieldErrors").isEmpty());
    }

    @Test
    @DisplayName("낙관적 잠금 실패는 409 VERSION_CONFLICT다")
    void optimisticLock() throws Exception {
        mockMvc.perform(get("/probe/stale"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERSION_CONFLICT"));
    }

    @Test
    @DisplayName("예상 못 한 예외는 내부 사정을 노출하지 않고 500 INTERNAL_ERROR다")
    void unexpected() throws Exception {
        mockMvc.perform(get("/probe/boom"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                // 스택트레이스·원인 메시지가 본문에 새어 나가면 안 된다(§8).
                .andExpect(jsonPath("$.message").value("일시적인 오류가 발생했습니다."));
    }


    // ---- 400과 422가 갈리는 지점 -----------------------------------------
    //
    // 규약은 하나다(§1.2): 스키마에 **없는** 필드가 400이고, 스키마에 **있는** 필드의 값이 틀린 것은
    // 422다. 바인딩이 스프링에서 실패했는지 잭슨에서 실패했는지는 요청자 입장에서 아무 차이가 없으므로
    // 그 차이가 상태코드로 새어 나가서는 안 된다.

    @Test
    @DisplayName("본문 enum 오타는 400이 아니라 422이고 그 필드를 짚는다")
    void bodyEnumTypo() throws Exception {
        mockMvc.perform(post("/probe/body").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"SINGUP\",\"count\":1}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("purpose"))
                .andExpect(jsonPath("$.fieldErrors[0].code").value("INVALID_TYPE"));
    }

    @Test
    @DisplayName("본문 숫자 필드에 문자열이 오면 422다")
    void bodyNumberTypo() throws Exception {
        mockMvc.perform(post("/probe/body").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"SIGNUP\",\"count\":\"한개\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("count"));
    }

    // 스키마에 없는 본문 필드의 400은 여기서 확인하지 않는다 — standalone MockMvc에는
    // spring.jackson.deserialization.fail-on-unknown-properties가 적용되지 않아 그 값이 조용히 무시된다.
    // 그 경로는 전체 컨텍스트로 도는 SearchApiTest#malformedSearchIs400 등이 덮는다.

    @Test
    @DisplayName("쿼리 파라미터 enum 오타는 400이 아니라 422다")
    void queryEnumTypo() throws Exception {
        mockMvc.perform(get("/probe/param").param("purpose", "NOPE"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("purpose"));
    }

    @Test
    @DisplayName("경로 변수 타입 불일치는 값 오류가 아니라 경로 오류이므로 400으로 남는다")
    void pathVariableTypeMismatch() throws Exception {
        mockMvc.perform(get("/probe/path/abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
    }

    // ---- DB 경합 ---------------------------------------------------------

    @Test
    @DisplayName("비관적 잠금 실패는 500이 아니라 409다 — 장애가 아니라 정상적인 경합이다")
    void pessimisticLock() throws Exception {
        mockMvc.perform(get("/probe/lock-wait"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERSION_CONFLICT"));
    }

    @Test
    @DisplayName("유니크 제약 경합도 409이며 원인 메시지를 노출하지 않는다")
    void dataIntegrityViolation() throws Exception {
        mockMvc.perform(get("/probe/duplicate-key"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VERSION_CONFLICT"))
                .andExpect(jsonPath("$.message").value(ErrorCode.VERSION_CONFLICT.defaultMessage()));
    }

    /** 계약만 확인하기 위한 테스트 전용 컨트롤러. */
    @RestController
    static class ProbeController {

        @GetMapping("/probe/list")
        CursorPage<String> list(CursorPageRequest request) {
            return CursorPage.last(List.of("limit=" + request.limit()));
        }

        @GetMapping("/probe/forbidden")
        void forbidden() {
            throw ApiException.of(ErrorCode.FORBIDDEN);
        }

        @GetMapping("/probe/domain")
        void domain() {
            throw ApiException.of(HttpStatus.CONFLICT, "LISTING_NOT_AVAILABLE", "이미 판매된 매물입니다.");
        }

        @GetMapping("/probe/stale")
        void stale() {
            throw new OptimisticLockingFailureException("version mismatch");
        }

        @PostMapping("/probe/body")
        void body(@RequestBody Payload payload) {
        }

        @GetMapping("/probe/param")
        void param(@RequestParam Purpose purpose) {
        }

        @GetMapping("/probe/path/{id}")
        void path(@PathVariable long id) {
        }

        @GetMapping("/probe/lock-wait")
        void lockWait() {
            throw new PessimisticLockingFailureException("Lock wait timeout exceeded; try restarting transaction");
        }

        @GetMapping("/probe/duplicate-key")
        void duplicateKey() {
            throw new DataIntegrityViolationException("Duplicate entry 'abc' for key 'uk_listing_code'");
        }

        @GetMapping("/probe/boom")
        void boom() {
            throw new IllegalStateException("데이터베이스 비밀번호가 틀렸습니다 — 절대 노출되면 안 되는 문구");
        }

        enum Purpose { SIGNUP, RESET }

        record Payload(Purpose purpose, int count) { }
    }
}
