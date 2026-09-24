package com.getit.dispute;

import com.getit.dispute.dto.DisputeDetailResponse;
import com.getit.dispute.dto.DisputeResponse;
import com.getit.dispute.dto.OpenDisputePayload;
import com.getit.dispute.dto.MyDisputeItem;
import com.getit.common.page.CursorPage;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.web.QueryParameters;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 분쟁 접수와 당사자 조회. 계약의 정본은 trade-api.md §4와 order-api.md §4다.
 *
 * <p>접수는 {@code multipart/form-data}다 — 업로드 전용 엔드포인트를 만들지 않는다. 분쟁·증빙·
 * 주문 전이가 한 트랜잭션이라, 업로드를 분리하면 어느 분쟁에도 매달리지 않은 파일이 디스크에
 * 남고 그것을 회수하는 작업과 초안 상태를 새로 만들어야 한다(order-api.md §5).
 *
 * <p>{@code Idempotency-Key}를 요구하지 않는다. 외부 호출도 정산·환불 생성도 없기 때문이다.
 * 대신 {@code version}은 필수다 — 주문 상태를 {@code DISPUTED}로 바꾸기 때문이다.
 */
@RestController
public class DisputeController {

    private final DisputeService disputeService;
    private final EvidenceStorage evidenceStorage;

    public DisputeController(DisputeService disputeService, EvidenceStorage evidenceStorage) {
        this.disputeService = disputeService;
        this.evidenceStorage = evidenceStorage;
    }

    @PostMapping(path = "/api/orders/{orderId}/disputes", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public DisputeResponse open(
            @PathVariable Long orderId,
            @RequestPart("payload") OpenDisputePayload payload,
            @RequestPart(name = "evidence", required = false) List<MultipartFile> evidence) {

        return disputeService.open(orderId, payload, evidence);
    }

    /** 공통 목록 규약(trade-api.md §1.3)을 따른다 — 커서 페이지이고 모르는 파라미터는 400이다. */
    @GetMapping("/api/disputes")
    public CursorPage<MyDisputeItem> mine(CursorPageRequest page, HttpServletRequest request) {
        QueryParameters.requireOnly(request, "cursor", "limit");
        return disputeService.mine(page);
    }

    @GetMapping("/api/disputes/{disputeId}")
    public DisputeDetailResponse detail(@PathVariable Long disputeId) {
        return disputeService.detail(disputeId);
    }

    /**
     * 증빙 파일 원본. <b>이 문서에서 유일하게 응답이 JSON이 아닌 경로다.</b>
     *
     * <p>{@code Content-Type}은 저장 시각에 <b>실제 바이트로 판정한</b> MIME을 그대로 쓴다.
     * 확장자를 보고 정하면, 검증을 통과한 파일과 다른 타입으로 내려 주는 순간 이 엔드포인트가
     * 배포 경로가 된다.
     *
     * <p>{@code Content-Disposition}을 {@code inline}이 아니라 파일 이름과 함께 두는 이유도
     * 같다 — 브라우저가 응답을 페이지로 해석하지 않게 한다.
     *
     * <p>분쟁이 {@code RESOLVED}된 뒤에도 계속 받을 수 있다. 감사 때 필요하다.
     */
    @GetMapping("/api/disputes/{disputeId}/evidence/{evidenceId}")
    public ResponseEntity<Resource> download(
            @PathVariable Long disputeId, @PathVariable Long evidenceId) throws IOException {

        DisputeEvidence evidence = disputeService.requireEvidence(disputeId, evidenceId);
        Path file = evidenceStorage.resolve(evidence.getFilePath());
        if (!Files.exists(file)) {
            throw DisputeErrors.evidenceNotFound();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(evidence.getMimeType()))
                .contentLength(Files.size(file))
                // Range 요청은 스프링이 이 리소스에 대해 처리한다(206 Partial Content).
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + sanitize(evidence.getOriginalName()) + "\"")
                .body(new FileSystemResource(file));
    }

    /** 헤더에 들어가는 값이므로 줄바꿈과 따옴표를 걷어낸다. 헤더 주입을 막는다. */
    private static String sanitize(String name) {
        return name == null ? "evidence" : name.replaceAll("[\r\n\"]", "_");
    }
}
