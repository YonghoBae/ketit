package com.getit.account;

import com.getit.account.dto.ReviewResponse;
import com.getit.account.dto.SellerReviewsResponse;
import com.getit.account.dto.WriteReviewRequest;
import com.getit.common.page.CursorPageRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 리뷰 API. 계약의 정본은 docs/api/account-api.md §5다.
 *
 * <p>경로가 두 접두사에 걸쳐 있어 클래스에 {@code @RequestMapping}을 두지 않는다 —
 * 작성은 주문 아래({@code /api/orders/{orderId}/reviews}), 조회는 회원 아래
 * ({@code /api/users/{userId}/reviews})다.
 *
 * <p><b>수정·삭제 엔드포인트가 존재하지 않는다</b>({@code ACC-REV-004}). 빠뜨린 것이 아니며
 * {@code PATCH}·{@code DELETE} 요청은 404다.
 */
@RestController
@Tag(name = "리뷰", description = "구매확정 주문의 판매자 평가와 공개 리뷰 목록")
public class ReviewController {

    private final ReviewService reviewService;

    public ReviewController(ReviewService reviewService) {
        this.reviewService = reviewService;
    }

    @PostMapping("/api/orders/{orderId}/reviews")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "리뷰 작성",
            description = "구매확정된 주문 1건에 대해 그 주문의 구매자만 쓸 수 있습니다. "
                    + "같은 트랜잭션에서 판매자 평균 평점과 앙코르 지수가 갱신됩니다.")
    public ReviewResponse write(
            @PathVariable Long orderId, @Valid @RequestBody WriteReviewRequest request) {
        return reviewService.write(orderId, request);
    }

    @GetMapping("/api/users/{userId}/reviews")
    @Operation(summary = "판매자 리뷰 목록",
            description = "인증이 필요하지 않습니다. 주문 식별자와 리뷰어 식별자는 담기지 않습니다.")
    @SecurityRequirements
    public SellerReviewsResponse listForSeller(
            @PathVariable Long userId, CursorPageRequest page) {
        return reviewService.listForSeller(userId, page);
    }
}
