package com.getit.contract;

/**
 * 매물 상태 전이. <b>구현은 BE-2(거래·주문), 호출은 BE-3(매물·가격제안)다.</b>
 *
 * <p>{@code listing.status}를 쓰는 곳을 한 군데로 모으기 위한 접점이다. 이 컬럼은
 * 판매자 등록·자동구매 매칭·수동구매·가격제안 예약·스케줄러가 모두 건드리는 이 시스템의
 * 가장 경합이 심한 값이고, 복귀 경로만 여섯 개다(listing-api.md §4.3).
 *
 * <p><b>BE-3은 매물의 나머지 컬럼(등록 정보, {@code deleted_at})만 쓰고 {@code status}는
 * 여기로 위임한다.</b> 반대로 BE-2는 등록 정보를 건드리지 않는다.
 */
public interface ListingStateService {

    /**
     * 가격제안 수락으로 매물을 10분 예약한다({@code AVAILABLE → RESERVED}).
     *
     * <p>매물 행 잠금을 잡고 상태를 확인한 뒤 전이한다. 이미 팔렸거나 다른 예약이 걸려 있으면
     * 상태 충돌이다.
     *
     * @param listingId      대상 매물
     * @param buyerId        예약을 가져가는 구매자. {@code listing.reserved_buyer_id}가 된다
     * @param reservedUntil  예약 만료 시각(수락 시점 + 10분)
     * @param expectedVersion 호출자가 읽은 {@code listing.version}
     * @throws com.getit.common.error.ApiException 상태 충돌이면 409, {@code version} 불일치면
     *                                            409 {@code VERSION_CONFLICT}
     */
    void reserveForOffer(Long listingId, Long buyerId, java.time.Instant reservedUntil, int expectedVersion);

    /**
     * 예약을 풀고 매물을 다시 유통시킨다({@code RESERVED → AVAILABLE}).
     *
     * <p>가격제안 만료·철회·거절이 호출한다({@code OFFER-RESV-003}).
     *
     * <p><b>판매자 상태 가드가 이 안에 들어 있다.</b> {@code user.seller_status}가 {@code ACTIVE}가
     * 아니면 {@code AVAILABLE}이 아니라 {@code SUSPENDED_BY_POLICY}로 되돌린다
     * ({@code LIST-STATE-007}). 호출자가 이 판단을 하지 않는다 — 같은 가드가 걸리는 복귀 경로가
     * 여섯 개고 그중 다섯이 BE-2 소유라 한 곳에 모아야 한다.
     *
     * @param listingId 대상 매물
     */
    void releaseReservation(Long listingId);

    /** LIST-STATE-006·007: 본인 확인 후 호출. 회차·판매자 가드를 확인하고 재활성한다. 호출자 TX에 합류한다. */
    default void reactivate(Long listingId, int expectedVersion) {
        throw new UnsupportedOperationException("매물 재활성 상태 전이 구현이 필요합니다.");
    }
}
