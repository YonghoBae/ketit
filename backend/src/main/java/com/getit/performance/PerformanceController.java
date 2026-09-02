package com.getit.performance;

import com.getit.performance.dto.PerformanceDetailResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 공연 카탈로그 API. 계약의 정본은 docs/api/performance-catalog-api.md다.
 *
 * <p>공개 읽기다 — 토큰이 없어도 401이 아니다. 허용 목록은
 * {@link com.getit.common.security.SecurityConfig}가 갖고 있다.
 *
 * <p>컨트롤러는 요청 DTO 검증과 응답 DTO 변환만 한다. 도메인 규칙은 서비스에 둔다
 * (backend-spring-convention.md §7). 오류 응답은 만들지 않는다 —
 * {@link com.getit.common.error.GlobalExceptionHandler} 한 곳이 만든다.
 *
 * <p>{@code performanceId}가 정수가 아니면 스프링이 {@code MethodArgumentTypeMismatchException}을
 * 던지고 공통 핸들러가 400 {@code MALFORMED_REQUEST}로 바꾼다. 여기서 따로 검사하지 않는다.
 */
@RestController
@RequestMapping("/api/performances")
public class PerformanceController {

    private final PerformanceService performanceService;

    public PerformanceController(PerformanceService performanceService) {
        this.performanceService = performanceService;
    }

    @GetMapping("/{performanceId}")
    public PerformanceDetailResponse getPerformance(@PathVariable Long performanceId) {
        return performanceService.getDetail(performanceId);
    }
}
