package com.getit.listing.dto;

import java.util.List;

/**
 * {@code PATCH /api/listings/{listingId}} 요청. 정본은 listing-api.md §3의 수정 가능 필드 표다.
 *
 * <p><b>record가 아니라 클래스인 이유는 "필드 생략"과 "명시적 null"을 구분해야 하기 때문이다</b>
 * (rest-api-convention.md §3.2). 세 가지가 그 구분에 걸린다.
 *
 * <ul>
 *   <li>실린 필드만 바꾸고 실리지 않은 필드는 그대로 둔다.</li>
 *   <li>{@code description}(과 {@code version}) 외의 필드가 <b>하나도 없을 때만</b> 상태 검사를
 *       건너뛴다({@code LIST-STATE-002} 예외). "무엇이 실렸는가"를 알아야 판정할 수 있다.</li>
 *   <li>좌석유형 전환에서 옛 유형 전용 필드는 자동으로 비워지지만, 같은 요청이 그 필드를
 *       명시적으로 실으면 422다. 최종 값만으로는 두 경우가 구분되지 않는다.</li>
 * </ul>
 *
 * <p>Jackson은 <b>요청 본문에 있는 필드의 세터만</b> 호출한다. 그래서 세터에서 플래그를 세우면
 * 존재 여부를 알 수 있다.
 *
 * <p>{@code performanceId}·{@code sessionStartsAt}는 여기 없다. 회차가 바뀌면 다른 매물이라
 * 수정이 아니라 재등록이며, 실어 보내면 스키마에 없는 필드로 400이다.
 */
public class UpdateListingRequest {

    private Integer version;

    private Integer quantity;
    private boolean quantityPresent;

    private String seatType;
    private boolean seatTypePresent;

    private String seatGrade;
    private boolean seatGradePresent;

    private Integer floor;
    private boolean floorPresent;

    private String zone;
    private boolean zonePresent;

    private String rowNo;
    private boolean rowNoPresent;

    private List<Integer> seatNumbers;
    private boolean seatNumbersPresent;

    private List<Integer> entryNo;
    private boolean entryNoPresent;

    private Boolean sellerAttestedAdjacent;
    private boolean sellerAttestedAdjacentPresent;

    private List<String> delivery;
    private boolean deliveryPresent;

    private String type;
    private boolean typePresent;

    private Integer price;
    private boolean pricePresent;

    private Integer faceValue;
    private boolean faceValuePresent;

    private Boolean negotiable;
    private boolean negotiablePresent;

    private DutchPayload dutch;
    private boolean dutchPresent;

    private String description;
    private boolean descriptionPresent;

    /**
     * {@code description}(과 {@code version})만 실린 요청인가.
     *
     * <p>참이면 상태 검사와 매칭 재실행을 건너뛴다. {@code description}을 다른 필드와 같이
     * 보내면 그 요청 전체가 통상 규칙({@code AVAILABLE}만)으로 판정된다.
     */
    public boolean isDescriptionOnly() {
        return descriptionPresent && !quantityPresent && !seatTypePresent && !seatGradePresent
                && !floorPresent && !zonePresent && !rowNoPresent && !seatNumbersPresent
                && !entryNoPresent && !sellerAttestedAdjacentPresent && !deliveryPresent
                && !typePresent && !pricePresent && !faceValuePresent && !negotiablePresent
                && !dutchPresent;
    }

    public Integer getVersion() {
        return version;
    }

    public void setVersion(Integer version) {
        this.version = version;
    }

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer value) {
        this.quantity = value;
        this.quantityPresent = true;
    }

    public boolean hasQuantity() {
        return quantityPresent;
    }

    public String getSeatType() {
        return seatType;
    }

    public void setSeatType(String value) {
        this.seatType = value;
        this.seatTypePresent = true;
    }

    public boolean hasSeatType() {
        return seatTypePresent;
    }

    public String getSeatGrade() {
        return seatGrade;
    }

    public void setSeatGrade(String value) {
        this.seatGrade = value;
        this.seatGradePresent = true;
    }

    public boolean hasSeatGrade() {
        return seatGradePresent;
    }

    public Integer getFloor() {
        return floor;
    }

    public void setFloor(Integer value) {
        this.floor = value;
        this.floorPresent = true;
    }

    public boolean hasFloor() {
        return floorPresent;
    }

    public String getZone() {
        return zone;
    }

    public void setZone(String value) {
        this.zone = value;
        this.zonePresent = true;
    }

    public boolean hasZone() {
        return zonePresent;
    }

    public String getRowNo() {
        return rowNo;
    }

    public void setRowNo(String value) {
        this.rowNo = value;
        this.rowNoPresent = true;
    }

    public boolean hasRowNo() {
        return rowNoPresent;
    }

    public List<Integer> getSeatNumbers() {
        return seatNumbers;
    }

    public void setSeatNumbers(List<Integer> value) {
        this.seatNumbers = value;
        this.seatNumbersPresent = true;
    }

    public boolean hasSeatNumbers() {
        return seatNumbersPresent;
    }

    public List<Integer> getEntryNo() {
        return entryNo;
    }

    public void setEntryNo(List<Integer> value) {
        this.entryNo = value;
        this.entryNoPresent = true;
    }

    public boolean hasEntryNo() {
        return entryNoPresent;
    }

    public Boolean getSellerAttestedAdjacent() {
        return sellerAttestedAdjacent;
    }

    public void setSellerAttestedAdjacent(Boolean value) {
        this.sellerAttestedAdjacent = value;
        this.sellerAttestedAdjacentPresent = true;
    }

    public boolean hasSellerAttestedAdjacent() {
        return sellerAttestedAdjacentPresent;
    }

    public List<String> getDelivery() {
        return delivery;
    }

    public void setDelivery(List<String> value) {
        this.delivery = value;
        this.deliveryPresent = true;
    }

    public boolean hasDelivery() {
        return deliveryPresent;
    }

    public String getType() {
        return type;
    }

    public void setType(String value) {
        this.type = value;
        this.typePresent = true;
    }

    public boolean hasType() {
        return typePresent;
    }

    public Integer getPrice() {
        return price;
    }

    public void setPrice(Integer value) {
        this.price = value;
        this.pricePresent = true;
    }

    public boolean hasPrice() {
        return pricePresent;
    }

    public Integer getFaceValue() {
        return faceValue;
    }

    public void setFaceValue(Integer value) {
        this.faceValue = value;
        this.faceValuePresent = true;
    }

    public boolean hasFaceValue() {
        return faceValuePresent;
    }

    public Boolean getNegotiable() {
        return negotiable;
    }

    public void setNegotiable(Boolean value) {
        this.negotiable = value;
        this.negotiablePresent = true;
    }

    public boolean hasNegotiable() {
        return negotiablePresent;
    }

    public DutchPayload getDutch() {
        return dutch;
    }

    public void setDutch(DutchPayload value) {
        this.dutch = value;
        this.dutchPresent = true;
    }

    public boolean hasDutch() {
        return dutchPresent;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String value) {
        this.description = value;
        this.descriptionPresent = true;
    }

    public boolean hasDescription() {
        return descriptionPresent;
    }
}
