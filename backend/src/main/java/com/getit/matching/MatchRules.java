package com.getit.matching;

import com.getit.agent.Agent;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * 상세 매칭 규칙. 정본은 {@code AP-MATCH-005}·{@code AP-MATCH-006}·{@code AP-MATCH-007}이다.
 *
 * <p>순수 함수만 둔다 — DB도 시계도 만지지 않는다. 이 규칙들이 매칭 결과를 결정하므로 단위
 * 테스트로 전 조합을 덮을 수 있어야 하고, 그러려면 부수효과가 없어야 한다.
 *
 * <h2>제한 없음의 표현</h2>
 * 구매자 조건에서 {@code NULL}과 빈 배열은 <b>제한 없음</b>이다. 반대로 매칭에 필요한 판매자
 * 값이 없으면 <b>불일치</b>다({@code AP-MATCH-006}). 이 비대칭이 규칙의 핵심이다 — 판매자가
 * 층을 적지 않은 매물은 "아무 층이나 괜찮다"가 아니라 "층을 판정할 수 없다"이다.
 */
public final class MatchRules {

    /** 서버가 거래방식을 고르는 순서. 조건이 아니라 결정이며 배송비가 여기서 갈린다. */
    private static final List<String> DELIVERY_PREFERENCE = List.of("PIN", "ONSITE", "SHIPPING", "OTHER");

    /** 배송 거래에만 붙는 고정 배송비. */
    public static final int SHIPPING_FEE = 3_000;

    private MatchRules() {
    }

    /**
     * 에이전트 조건과 매물이 맞는지 판정한다. 프리필터가 이미 거른 축(공연·회차·매수·최대가격)도
     * 여기서 다시 본다 — 프리필터는 성능 장치이지 정확성의 근거가 아니다.
     *
     * @param now 더치 단가를 계산할 기준 시각
     */
    public static boolean matches(Agent agent, ListingRow listing, Instant now) {
        // 본인 매물은 잡지 않는다(AP-MATCH-010). 수동구매의 SELF_PURCHASE_FORBIDDEN과 같은 규칙을
        // 자동구매에서 표현한 것이고, 여기서 막지 않으면 승인까지 나간 뒤 주문·채팅방 생성이
        // 터진다 — 채팅방은 판매자와 구매자가 다른 사람임을 전제한다(OFFER-CHAT-001).
        if (listing.sellerId().equals(agent.getUserId())) {
            return false;
        }
        // 부분 구매는 없다. 매수가 정확히 같지 않으면 후보가 아니다(AP-MATCH-007).
        if (agent.getQuantity() != listing.quantity()) {
            return false;
        }
        if (agent.getSessionId() != null && !agent.getSessionId().equals(listing.sessionId())) {
            return false;
        }
        if (DutchPricer.unitPriceOf(listing, now) > agent.getMaxUnitPrice()) {
            return false;
        }
        return matchesSeat(agent, listing)
                && matchesAdjacency(agent, listing)
                && matchesDelivery(agent, listing)
                && matchesSellerScore(agent, listing);
    }

    private static boolean matchesSeat(Agent agent, ListingRow listing) {
        if (agent.getSeatType() != null && !agent.getSeatType().equals(listing.seatType())) {
            return false;
        }
        if (!agent.getSeatGrades().isEmpty() && !agent.getSeatGrades().contains(listing.seatGrade())) {
            return false;
        }
        if (!matchesFloor(agent, listing)) {
            return false;
        }
        if (!agent.getZones().isEmpty()) {
            // 구역은 판매자 선택 입력이라 비어 있을 수 있다. 값이 없으면 판정 불가 = 불일치다
            // (AP-MATCH-006). 대조는 정확히 일치뿐이다 — 부분 일치로 넓히면 자동결제가 다른
            // 자리를 사 버린다(AP-MATCH-005).
            if (listing.zone() == null || !agent.getZones().contains(listing.zone())) {
                return false;
            }
        }
        return matchesRow(agent, listing) && matchesFrontNumber(agent, listing);
    }

    /**
     * 층 범위. 열·앞번호와 같은 모양이며 {@code listing.floor}와 정수로 비교한다
     * ({@code AP-MATCH-005}).
     *
     * <p>판매자가 층을 적지 않았으면(스탠딩) 판정할 수 없으므로 불일치다({@code AP-MATCH-006}).
     * 조건을 걸지 않으면 그런 매물도 그대로 후보다.
     */
    private static boolean matchesFloor(Agent agent, ListingRow listing) {
        Integer min = agent.getMinFloor();
        Integer max = agent.getMaxFloor();
        if (min == null && max == null) {
            return true;
        }
        Integer floor = listing.floor();
        if (floor == null) {
            return false;
        }
        return (min == null || floor >= min) && (max == null || floor <= max);
    }

    /**
     * 열 범위는 <b>숫자로 적힌 열에만 걸린다</b>({@code AP-MATCH-005}).
     *
     * <p>{@code listing.row_no}는 {@code VARCHAR(20)}이다 — "공연장 표기가 숫자가 아닐 수 있어
     * 문자열이다"(ERD §3.6). {@code 가}열과 {@code A}열 사이에는 대소가 없어 문자열로는 범위
     * 판정이 성립하지 않으므로, 순수 숫자만 정수로 읽어 둔 {@code row_no_num}과 비교한다.
     *
     * <p>따라서 <b>조건을 건 순간 숫자가 아닌 열의 매물은 불일치</b>다. 판정에 필요한 판매자
     * 값이 없는 것과 같은 취급이며({@code AP-MATCH-006}), 조건을 걸지 않으면 그런 매물도 그대로
     * 후보다.
     */
    private static boolean matchesRow(Agent agent, ListingRow listing) {
        Integer min = agent.getMinRowNo();
        Integer max = agent.getMaxRowNo();
        if (min == null && max == null) {
            return true;
        }
        Integer row = listing.rowNoNum();
        if (row == null) {
            return false;
        }
        return (min == null || row >= min) && (max == null || row <= max);
    }

    /**
     * 앞번호 범위는 <b>매물의 모든 번호가</b> 범위 안일 때만 통과한다.
     *
     * <p>최솟값만 보면 앞자리 1장과 뒷자리 1장을 묶은 2매 매물이 앞자리 조건을 통과해 버린다
     * ({@code AP-MATCH-005}, ERD §3.6).
     *
     * <p>상한 판정은 검색 필터와 같은 술어다({@code SRCH-FLT-007}). <b>하한은 에이전트에만
     * 있다</b> — 검색 필터 항목은 {@code SRCH-FLT-001}의 닫힌 집합이라 축을 더하지 않는다.
     */
    private static boolean matchesFrontNumber(Agent agent, ListingRow listing) {
        Integer min = agent.getMinFrontNumber();
        Integer max = agent.getMaxFrontNumber();
        if (min == null && max == null) {
            return true;
        }
        List<Integer> numbers = listing.frontNumbers();
        if (numbers.isEmpty()) {
            // 비교할 번호가 없으면 판정 불가 = 불일치.
            return false;
        }
        return numbers.stream().allMatch(n -> n != null
                && (min == null || n >= min)
                && (max == null || n <= max));
    }

    /**
     * 연석은 판매자 표기({@code seller_attested_adjacent})만 본다. 좌석번호의 산술적 연속성을
     * 요구하지 않는다({@code AP-MATCH-005}) — 좌석 배치가 홀짝으로 나뉘는 공연장이 있어서
     * 번호 연속성이 실제 인접을 뜻하지 않는다.
     */
    private static boolean matchesAdjacency(Agent agent, ListingRow listing) {
        return !agent.isAdjacentOnly() || listing.sellerAttestedAdjacent();
    }

    private static boolean matchesDelivery(Agent agent, ListingRow listing) {
        if (agent.getDeliveryMethods().isEmpty()) {
            return true;
        }
        return agent.getDeliveryMethods().stream().anyMatch(listing.delivery()::contains);
    }

    private static boolean matchesSellerScore(Agent agent, ListingRow listing) {
        BigDecimal required = agent.getMinSellerReviewScore();
        if (required == null) {
            return true;
        }
        BigDecimal actual = listing.sellerReviewScore();
        // 후기가 없는 판매자는 "0점"이 아니라 판정 불가다. 0점으로 치면 신규 판매자가
        // 최소평점 조건을 건 모든 에이전트에서 영구히 배제된다.
        return actual != null && actual.compareTo(required) >= 0;
    }

    /**
     * 실제 거래방식 하나를 고른다. 교집합에서 {@code PIN → ONSITE → SHIPPING → OTHER} 순서다.
     *
     * <p>구매자가 조건을 비웠으면 판매자가 제시한 방식 전체가 교집합이다.
     */
    public static String chooseDeliveryMethod(Agent agent, ListingRow listing) {
        List<String> buyerChoices = agent.getDeliveryMethods();
        for (String method : DELIVERY_PREFERENCE) {
            boolean sellerOffers = listing.delivery().contains(method);
            boolean buyerAccepts = buyerChoices.isEmpty() || buyerChoices.contains(method);
            if (sellerOffers && buyerAccepts) {
                return method;
            }
        }
        // matches()가 통과한 뒤에만 불리므로 교집합은 비어 있지 않다. 여기 오면 규칙이 갈라진 것이다.
        throw new IllegalStateException(
                "거래방식 교집합이 비었다. 상세 매칭과 거래방식 선택 규칙이 어긋났다: listing="
                        + listing.id() + ", agent=" + agent.getId());
    }

    /** 배송이면 3,000원, 아니면 0원이다. */
    public static int shippingFeeFor(String deliveryMethod) {
        return "SHIPPING".equals(deliveryMethod) ? SHIPPING_FEE : 0;
    }
}
