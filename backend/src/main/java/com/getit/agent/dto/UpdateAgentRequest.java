package com.getit.agent.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * {@code PATCH /api/automatic-purchases/{agentId}} 요청.
 *
 * <p><b>record가 아니라 클래스인 이유는 "필드 생략"과 "명시적 null"을 구분해야 하기 때문이다</b>
 * (rest-api-convention.md §3.2). 명세가 "보낸 필드만 갱신한다. 스칼라 조건을 비우려면 {@code null}을
 * 명시한다"고 규정하므로 둘을 같게 다루면 안 된다 — 생략은 "그대로 두라", 명시적 null은 "비우라"다.
 *
 * <p>Jackson은 <b>요청 본문에 있는 필드의 세터만</b> 호출한다. 그래서 세터에서 플래그를 세우면
 * 존재 여부를 알 수 있다. {@code Optional} 필드나 별도 래퍼 타입보다 의존성이 없고 동작이 명확하다.
 */
public class UpdateAgentRequest {

    private Integer version;

    private Long paymentMethodId;
    private boolean paymentMethodIdPresent;

    private Integer maxUnitPrice;
    private boolean maxUnitPricePresent;

    private Integer quantity;
    private boolean quantityPresent;

    private String seatType;
    private boolean seatTypePresent;

    private List<String> seatGrades;
    private boolean seatGradesPresent;

    private Integer minFloor;
    private boolean minFloorPresent;

    private Integer maxFloor;
    private boolean maxFloorPresent;

    private List<String> zones;
    private boolean zonesPresent;

    private Integer minRowNo;
    private boolean minRowNoPresent;

    private Integer maxRowNo;
    private boolean maxRowNoPresent;

    private Integer minFrontNumber;
    private boolean minFrontNumberPresent;

    private Integer maxFrontNumber;
    private boolean maxFrontNumberPresent;

    private Boolean adjacentOnly;
    private boolean adjacentOnlyPresent;

    private List<String> deliveryMethods;
    private boolean deliveryMethodsPresent;

    private BigDecimal minSellerReviewScore;
    private boolean minSellerReviewScorePresent;

    private OffsetDateTime expiresAt;
    private boolean expiresAtPresent;

    public Integer getVersion() {
        return version;
    }

    public void setVersion(Integer version) {
        this.version = version;
    }

    public Long getPaymentMethodId() {
        return paymentMethodId;
    }

    public void setPaymentMethodId(Long value) {
        this.paymentMethodId = value;
        this.paymentMethodIdPresent = true;
    }

    public boolean hasPaymentMethodId() {
        return paymentMethodIdPresent;
    }

    public Integer getMaxUnitPrice() {
        return maxUnitPrice;
    }

    public void setMaxUnitPrice(Integer value) {
        this.maxUnitPrice = value;
        this.maxUnitPricePresent = true;
    }

    public boolean hasMaxUnitPrice() {
        return maxUnitPricePresent;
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

    public List<String> getSeatGrades() {
        return seatGrades;
    }

    public void setSeatGrades(List<String> value) {
        this.seatGrades = value;
        this.seatGradesPresent = true;
    }

    public boolean hasSeatGrades() {
        return seatGradesPresent;
    }

    public Integer getMinFloor() {
        return minFloor;
    }

    public void setMinFloor(Integer value) {
        this.minFloor = value;
        this.minFloorPresent = true;
    }

    public boolean hasMinFloor() {
        return minFloorPresent;
    }

    public Integer getMaxFloor() {
        return maxFloor;
    }

    public void setMaxFloor(Integer value) {
        this.maxFloor = value;
        this.maxFloorPresent = true;
    }

    public boolean hasMaxFloor() {
        return maxFloorPresent;
    }

    public List<String> getZones() {
        return zones;
    }

    public void setZones(List<String> value) {
        this.zones = value;
        this.zonesPresent = true;
    }

    public boolean hasZones() {
        return zonesPresent;
    }

    public Integer getMinRowNo() {
        return minRowNo;
    }

    public void setMinRowNo(Integer value) {
        this.minRowNo = value;
        this.minRowNoPresent = true;
    }

    public boolean hasMinRowNo() {
        return minRowNoPresent;
    }

    public Integer getMaxRowNo() {
        return maxRowNo;
    }

    public void setMaxRowNo(Integer value) {
        this.maxRowNo = value;
        this.maxRowNoPresent = true;
    }

    public boolean hasMaxRowNo() {
        return maxRowNoPresent;
    }

    public Integer getMinFrontNumber() {
        return minFrontNumber;
    }

    public void setMinFrontNumber(Integer value) {
        this.minFrontNumber = value;
        this.minFrontNumberPresent = true;
    }

    public boolean hasMinFrontNumber() {
        return minFrontNumberPresent;
    }

    public Integer getMaxFrontNumber() {
        return maxFrontNumber;
    }

    public void setMaxFrontNumber(Integer value) {
        this.maxFrontNumber = value;
        this.maxFrontNumberPresent = true;
    }

    public boolean hasMaxFrontNumber() {
        return maxFrontNumberPresent;
    }

    public Boolean getAdjacentOnly() {
        return adjacentOnly;
    }

    public void setAdjacentOnly(Boolean value) {
        this.adjacentOnly = value;
        this.adjacentOnlyPresent = true;
    }

    public boolean hasAdjacentOnly() {
        return adjacentOnlyPresent;
    }

    public List<String> getDeliveryMethods() {
        return deliveryMethods;
    }

    public void setDeliveryMethods(List<String> value) {
        this.deliveryMethods = value;
        this.deliveryMethodsPresent = true;
    }

    public boolean hasDeliveryMethods() {
        return deliveryMethodsPresent;
    }

    public BigDecimal getMinSellerReviewScore() {
        return minSellerReviewScore;
    }

    public void setMinSellerReviewScore(BigDecimal value) {
        this.minSellerReviewScore = value;
        this.minSellerReviewScorePresent = true;
    }

    public boolean hasMinSellerReviewScore() {
        return minSellerReviewScorePresent;
    }

    public OffsetDateTime getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(OffsetDateTime value) {
        this.expiresAt = value;
        this.expiresAtPresent = true;
    }

    public boolean hasExpiresAt() {
        return expiresAtPresent;
    }
}
