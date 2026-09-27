package com.getit.agent;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Enumerated;
import jakarta.persistence.EnumType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

/**
 * 자동구매 조건 한 줄. 스키마 정본은 docs/erd/getit-erd.md §3.8이다.
 *
 * <p>스레드도 큐도 없다. 조건과 우선순위와 종결 상태를 한 행에 담고, 매칭은 매물 쪽에서
 * 이 행들을 조회해 간다.
 *
 * <h2>{@code createdAt}이 공용 부모를 쓰지 않는 이유</h2>
 * {@link com.getit.common.jpa.BaseCreatedAtEntity}의 {@code createdAt}은 {@code updatable = false}다.
 * 대부분의 테이블에서 생성 시각은 불변이기 때문이다. <b>그런데 {@code agent.created_at}은
 * 생성 시각이 아니라 매칭 우선순위 축이고, 수정·연장 때마다 현재 시각으로 갱신해 대기열 뒤로
 * 보낸다</b>({@code AP-REG-004}). 반복 수정으로 1순위를 영구 점유하는 것을 막는 장치다.
 * 그래서 이 엔터티만 두 시각 컬럼을 직접 선언한다.
 */
@Entity
@Table(name = "agent")
@EntityListeners(AuditingEntityListener.class)
public class Agent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id", nullable = false)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "payment_method_id", nullable = false)
    private Long paymentMethodId;

    /**
     * 재생성의 원본. 직접 등록한 에이전트는 {@code null}이다.
     *
     * <p>{@code ux_agent_source} 유니크 인덱스가 원본 하나당 재생성 한 번을 강제한다
     * ({@code AP-REG-007}). NULL은 유니크 인덱스에서 서로 충돌하지 않으므로 직접 등록한
     * 에이전트끼리는 제한받지 않는다.
     */
    @Column(name = "source_agent_id")
    private Long sourceAgentId;

    @Column(name = "performance_id", nullable = false)
    private Long performanceId;

    /** NULL이면 전 회차 허용. */
    @Column(name = "session_id")
    private Long sessionId;

    @Column(name = "max_unit_price", nullable = false)
    private Integer maxUnitPrice;

    @Column(name = "quantity", nullable = false)
    private Integer quantity;

    /** NULL이면 지정석·스탠딩 둘 다 허용. */
    @Column(name = "seat_type", length = 20)
    private String seatType;

    /** {@code []}가 제한 없음이다. <b>절대 null이 아니다</b>(trade-api.md §3.1). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "seat_grades", nullable = false, columnDefinition = "json")
    private List<String> seatGrades = List.of();

    /**
     * 층 하한. 열·앞번호와 같은 범위 조건이다({@code AP-REG-001}).
     *
     * <p>2026-09-23까지는 {@code floors} JSON 복수 선택이었고, 그 공연에 지금 올라온 매물에서
     * 집계한 후보 중에서만 고를 수 있었다. 그래서 <b>매물이 하나도 없는 공연에서는 층을 걸
     * 방법이 아예 없었다</b> — 아직 오지 않은 매물을 기다리는 것이 에이전트의 본래 쓰임인데
     * 그 경우에만 축 하나가 사라지는 셈이었다.
     *
     * <p>범위는 후보가 없어도 적을 수 있고, 없는 층을 적으면 안 잡힐 뿐이다. {@code listing.floor}가
     * INT라 구역과 달리 구매자가 적은 {@code 1}과 판매자가 적은 {@code 1} 사이에 표기가 갈라질
     * 여지도 없다.
     */
    @Column(name = "min_floor")
    private Integer minFloor;

    @Column(name = "max_floor")
    private Integer maxFloor;

    /**
     * 구역 복수 조건. {@code listing.zone} 문자열과 정확히 일치할 때만 통과한다(AP-MATCH-005).
     *
     * <p>2026-09-23에 조건이 됐다. 구매자는 그 공연에 등록된 값 중에서만 고르므로 미래 매물의
     * 표기를 예측할 필요가 없다(AP-REG-009). 자유 입력은 화면이 막는다.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "zones", nullable = false, columnDefinition = "json")
    private List<String> zones = List.of();

    /**
     * 열 하한. {@code listing.row_no_num}과 비교하므로 <b>숫자로 적힌 열에만 걸린다</b>
     * ({@code AP-MATCH-005}). 지정석에만 있다.
     */
    @Column(name = "min_row_no")
    private Integer minRowNo;

    @Column(name = "max_row_no")
    private Integer maxRowNo;

    @Column(name = "min_front_number")
    private Integer minFrontNumber;

    @Column(name = "max_front_number")
    private Integer maxFrontNumber;

    @Column(name = "adjacent_only", nullable = false)
    private boolean adjacentOnly;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "delivery_methods", nullable = false, columnDefinition = "json")
    private List<String> deliveryMethods = List.of();

    @Column(name = "min_seller_review_score", precision = 3, scale = 2)
    private BigDecimal minSellerReviewScore;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    private AgentStatus status;

    @Version
    @Column(name = "version", nullable = false)
    private int version;

    /**
     * 소유자가 목록에서 숨긴 시각. NULL이면 목록에 보인다({@code AP-REG-011}).
     *
     * <p>상태가 아니라 소유자의 표시 값이다. 그래서 엔터티 메서드가 없고 {@link AgentRepository}의
     * 벌크 갱신만 쓴다 — 더티 체킹으로 쓰면 {@code @Version}이 올라가, 목록을 연 다른 탭이 들고 있는
     * {@code version}이 숨김 하나 때문에 낡는다. 숨길 수 있는 것은 종결 상태뿐이고 종결 상태에서
     * 나가는 전이가 없으므로 {@code version}으로 막을 경쟁도 없다.
     */
    @Column(name = "hidden_at", insertable = false, updatable = false)
    private Instant hiddenAt;

    /** 우선순위 축. 수정·연장이 현재 시각으로 갱신한다 — 위 클래스 주석 참조. */
    @CreatedDate
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Agent() {
    }

    /** 새 에이전트. {@code ACTIVE}·{@code version = 0}으로 시작한다. */
    public static Agent register(
            Long userId,
            Long paymentMethodId,
            Long performanceId,
            Long sessionId,
            Integer maxUnitPrice,
            Integer quantity,
            String seatType,
            List<String> seatGrades,
            Integer minFloor,
            Integer maxFloor,
            List<String> zones,
            Integer minRowNo,
            Integer maxRowNo,
            Integer minFrontNumber,
            Integer maxFrontNumber,
            boolean adjacentOnly,
            List<String> deliveryMethods,
            BigDecimal minSellerReviewScore,
            Instant expiresAt) {

        Agent agent = new Agent();
        agent.userId = userId;
        agent.paymentMethodId = paymentMethodId;
        agent.performanceId = performanceId;
        agent.sessionId = sessionId;
        agent.maxUnitPrice = maxUnitPrice;
        agent.quantity = quantity;
        agent.seatType = seatType;
        agent.seatGrades = List.copyOf(seatGrades);
        agent.minFloor = minFloor;
        agent.maxFloor = maxFloor;
        agent.zones = List.copyOf(zones);
        agent.minRowNo = minRowNo;
        agent.maxRowNo = maxRowNo;
        agent.minFrontNumber = minFrontNumber;
        agent.maxFrontNumber = maxFrontNumber;
        agent.adjacentOnly = adjacentOnly;
        agent.deliveryMethods = List.copyOf(deliveryMethods);
        agent.minSellerReviewScore = minSellerReviewScore;
        agent.expiresAt = expiresAt;
        agent.status = AgentStatus.ACTIVE;
        return agent;
    }

    /** 종결된 에이전트의 조건을 복사한다. 만료시각과 결제수단만 새로 받는다(§3 recreate). */
    public Agent copyForRecreate(Long newPaymentMethodId, Instant newExpiresAt) {
        Agent copy = register(
                userId, newPaymentMethodId, performanceId, sessionId, maxUnitPrice, quantity,
                seatType, seatGrades, minFloor, maxFloor, zones, minRowNo, maxRowNo, minFrontNumber, maxFrontNumber, adjacentOnly, deliveryMethods,
                minSellerReviewScore, newExpiresAt);
        copy.sourceAgentId = this.id;
        return copy;
    }

    /**
     * 조건을 갱신하고 <b>우선순위를 대기열 뒤로 보낸다</b>({@code AP-REG-004}).
     *
     * <p>{@code null}을 넘긴 스칼라 조건은 "제한 없음"으로 비운다. 호출자가 요청에 없던 필드를
     * 걸러서 넘긴다 — 여기서는 보내온 값을 그대로 반영한다.
     */
    public void update(
            Long newPaymentMethodId,
            Integer newMaxUnitPrice,
            Integer newQuantity,
            String newSeatType,
            List<String> newSeatGrades,
            Integer newMinFloor,
            Integer newMaxFloor,
            List<String> newZones,
            Integer newMinRowNo,
            Integer newMaxRowNo,
            Integer newMinFrontNumber,
            Integer newMaxFrontNumber,
            Boolean newAdjacentOnly,
            List<String> newDeliveryMethods,
            BigDecimal newMinSellerReviewScore,
            Instant newExpiresAt,
            Instant now) {

        this.paymentMethodId = newPaymentMethodId;
        this.maxUnitPrice = newMaxUnitPrice;
        this.quantity = newQuantity;
        this.seatType = newSeatType;
        this.seatGrades = List.copyOf(newSeatGrades);
        this.minFloor = newMinFloor;
        this.maxFloor = newMaxFloor;
        this.zones = List.copyOf(newZones);
        this.minRowNo = newMinRowNo;
        this.maxRowNo = newMaxRowNo;
        this.minFrontNumber = newMinFrontNumber;
        this.maxFrontNumber = newMaxFrontNumber;
        this.adjacentOnly = Boolean.TRUE.equals(newAdjacentOnly);
        this.deliveryMethods = List.copyOf(newDeliveryMethods);
        this.minSellerReviewScore = newMinSellerReviewScore;
        this.expiresAt = newExpiresAt;
        this.createdAt = now;
    }

    /** 만료시각만 늘리고 우선순위를 뒤로 보낸다. 자동 연장은 존재하지 않는다({@code AP-REG-006}). */
    public void extend(Instant newExpiresAt, Instant now) {
        this.expiresAt = newExpiresAt;
        this.createdAt = now;
    }

    public void cancel() {
        this.status = AgentStatus.CANCELLED;
    }

    /**
     * 결제수단이 해지돼 더 진행할 수 없다({@code AP-REG-008}).
     *
     * <p>{@code ACTIVE}에서만 부른다 — {@code PAYMENT_PENDING}은 승인 결과를 받아야 하므로
     * 여기서 끊지 않는다. 그 판단은 {@link AgentTerminationServiceImpl}이 한다.
     */
    public void invalidatePaymentMethod() {
        this.status = AgentStatus.PAYMENT_METHOD_INVALID;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public Long getPaymentMethodId() {
        return paymentMethodId;
    }

    public Long getSourceAgentId() {
        return sourceAgentId;
    }

    public Long getPerformanceId() {
        return performanceId;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public Integer getMaxUnitPrice() {
        return maxUnitPrice;
    }

    public Integer getQuantity() {
        return quantity;
    }

    public String getSeatType() {
        return seatType;
    }

    public List<String> getSeatGrades() {
        return seatGrades == null ? List.of() : List.copyOf(seatGrades);
    }

    public Integer getMinFloor() {
        return minFloor;
    }

    public Integer getMaxFloor() {
        return maxFloor;
    }

    public List<String> getZones() {
        return zones == null ? List.of() : List.copyOf(zones);
    }

    public Integer getMinRowNo() {
        return minRowNo;
    }

    public Integer getMaxRowNo() {
        return maxRowNo;
    }

    public Integer getMinFrontNumber() {
        return minFrontNumber;
    }

    public Integer getMaxFrontNumber() {
        return maxFrontNumber;
    }

    public boolean isAdjacentOnly() {
        return adjacentOnly;
    }

    public List<String> getDeliveryMethods() {
        return deliveryMethods == null ? List.of() : List.copyOf(deliveryMethods);
    }

    public BigDecimal getMinSellerReviewScore() {
        return minSellerReviewScore;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public AgentStatus getStatus() {
        return status;
    }

    public int getVersion() {
        return version;
    }

    public Instant getHiddenAt() {
        return hiddenAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
