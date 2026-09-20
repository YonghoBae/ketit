package com.getit.listing;

import com.getit.listing.dto.CreateListingRequest;
import com.getit.listing.dto.ListingResponse;
import com.getit.listing.dto.UpdateListingRequest;
import com.getit.payment.PaymentOrchestrator;
import org.springframework.stereotype.Service;

/**
 * 등록·수정의 <b>트랜잭션 밖</b> 절차. 정본은 listing-api.md §3의 부수 효과와 SEQ-02다.
 *
 * <p>순서가 이 클래스의 전부다.
 * <ol>
 *   <li>매물과 매칭 결과를 커밋한다({@link ListingService} — 여기까지가 트랜잭션).</li>
 *   <li>체결됐다면 커밋 이후에 카드 승인을 위임한다. 승인이 성공하면 매물은 {@code SOLD},
 *       실패하면 {@code AVAILABLE}로 되돌아간다.</li>
 *   <li>바뀐 상태를 <b>다시 읽어</b> 응답을 만든다.</li>
 * </ol>
 *
 * <p><b>왜 별도 빈인가.</b> 승인은 외부 호출이다. 트랜잭션 안에서 부르면 매물 행 잠금을 쥔 채
 * 카드사를 기다리게 된다. 같은 빈 안에서 자기 {@code @Transactional} 메서드를 부르면 프록시를
 * 거치지 않아 경계가 사라지므로, 트랜잭션 경계를 빈 경계로 만들어 순서를 코드 모양으로 강제한다.
 *
 * <p>3번이 2번 뒤여야 하는 이유는 {@code §3} 부수 효과 4다 — 등록 응답의 {@code status}가
 * {@code PAYMENT_PENDING}이나 {@code SOLD}일 수 있다. 응답을 먼저 만들면 체결됐는데도
 * {@code AVAILABLE}을 돌려준다.
 */
@Service
public class ListingRegistrationService {

    private final ListingService listingService;
    private final PaymentOrchestrator paymentOrchestrator;

    public ListingRegistrationService(
            ListingService listingService, PaymentOrchestrator paymentOrchestrator) {

        this.listingService = listingService;
        this.paymentOrchestrator = paymentOrchestrator;
    }

    public ListingResponse register(CreateListingRequest request) {
        ListingService.Claimed claimed = listingService.create(request);
        claimed.paymentId().ifPresent(paymentOrchestrator::authorize);
        return listingService.ownerView(claimed.listingId());
    }

    public ListingResponse update(Long listingId, UpdateListingRequest request) {
        ListingService.Claimed claimed = listingService.update(listingId, request);
        claimed.paymentId().ifPresent(paymentOrchestrator::authorize);
        return listingService.ownerView(claimed.listingId());
    }
}
