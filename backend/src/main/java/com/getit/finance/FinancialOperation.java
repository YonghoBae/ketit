package com.getit.finance;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

/**
 * SSAFY 금융망 호출 하나의 마커. 정본은 ERD §3과 automatic-purchase-requirements.md §3이다.
 *
 * <h2>이 테이블이 존재하는 이유</h2>
 * SSAFY 금융망에는 토스페이먼츠 같은 멱등 보장이 없다. 이체 요청을 보내고 응답을 잃으면
 * <b>보냈는지조차 알 수 없다.</b> 그래서 보내기 <b>전에</b> {@code PREPARED}로 행을 커밋하고,
 * 보내는 순간 {@code request_started_at}을 적어 {@code STARTED}로 옮긴다. 재시작 후 이 마커를
 * 보면 "이미 보냈다"를 알 수 있고, 그때는 재이체 대신 조회로만 대사한다.
 *
 * <p>2026-09-01 개정으로 <b>이 테이블은 SSAFY 경계에만 남았다</b>. 카드결제·환불은 토스페이먼츠의
 * {@code Idempotency-Key}가 같은 문제를 없애므로 이 마커를 쓰지 않는다.
 *
 * <h2>기관거래고유번호는 작업마다 새로 채번한다</h2>
 * 토스 멱등키와 정반대다. 저쪽은 재시도마다 <b>같은</b> 값을 재사용하고, 이쪽은 요청마다
 * <b>새</b> 값을 쓴다. 재시도는 원 작업을 재전송하는 것이 아니라 <b>새 {@code PREPARED} 자식
 * 작업</b>을 만드는 것이다.
 */
@Entity
@Table(name = "financial_operation")
public class FinancialOperation extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "owner_type", nullable = false, length = 30)
    private OwnerType ownerType;

    @Column(name = "owner_id", nullable = false)
    private Long ownerId;

    @Enumerated(EnumType.STRING)
    @Column(name = "operation_type", nullable = false, length = 30)
    private OperationType operationType;

    /** 원 mutation은 {@code null}. 조회·재시도가 원 작업을 가리킨다. */
    @Column(name = "parent_operation_id")
    private Long parentOperationId;

    @Column(name = "provider_request_id", nullable = false, length = 36)
    private String providerRequestId;

    @Column(name = "institution_tx_id", nullable = false, length = 20)
    private String institutionTxId;

    @Column(name = "provider_transaction_id", length = 32)
    private String providerTransactionId;

    /**
     * 요청을 실제로 발행한 시각.
     *
     * <p><b>non-null이면 이 작업의 mutation을 다시 보내지 않는다.</b> 이 한 줄이 이중 이체를
     * 막는 전부다.
     */
    @Column(name = "request_started_at")
    private Instant requestStartedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private FinancialOperationStatus status;

    protected FinancialOperation() {
    }

    /** 발행 전에 커밋하는 마커. 이 상태에서만 mutation을 보낸다. */
    public static FinancialOperation prepared(
            OwnerType ownerType, Long ownerId, OperationType operationType, Long parentOperationId) {

        FinancialOperation operation = new FinancialOperation();
        operation.ownerType = ownerType;
        operation.ownerId = ownerId;
        operation.operationType = operationType;
        operation.parentOperationId = parentOperationId;
        operation.providerRequestId = UUID.randomUUID().toString();
        operation.institutionTxId = newInstitutionTxId();
        operation.status = FinancialOperationStatus.PREPARED;
        return operation;
    }

    /**
     * 발행 직전에 부른다. <b>이 커밋이 끝난 뒤에만</b> 외부 호출이 나간다.
     *
     * @return 이미 발행된 작업이면 {@code false} — 그때는 보내면 안 된다
     */
    public boolean start(Instant now) {
        if (requestStartedAt != null) {
            return false;
        }
        requestStartedAt = now;
        status = FinancialOperationStatus.STARTED;
        return true;
    }

    public void succeed(String providerTransactionId) {
        this.providerTransactionId = providerTransactionId;
        this.status = FinancialOperationStatus.SUCCEEDED;
    }

    public void fail() {
        this.status = FinancialOperationStatus.FAILED;
    }

    public void markUnknown() {
        this.status = FinancialOperationStatus.UNKNOWN;
    }

    public void requireReview() {
        this.status = FinancialOperationStatus.REVIEW_REQUIRED;
    }

    /** 요청마다 새로 채번하는 20자리. 재사용하면 제공자가 중복으로 거절한다. */
    private static String newInstitutionTxId() {
        StringBuilder sb = new StringBuilder(20);
        for (int i = 0; i < 20; i++) {
            sb.append(ThreadLocalRandom.current().nextInt(10));
        }
        return sb.toString();
    }

    public Long getId() {
        return id;
    }

    public OwnerType getOwnerType() {
        return ownerType;
    }

    public Long getOwnerId() {
        return ownerId;
    }

    public OperationType getOperationType() {
        return operationType;
    }

    public Long getParentOperationId() {
        return parentOperationId;
    }

    public String getProviderRequestId() {
        return providerRequestId;
    }

    public String getInstitutionTxId() {
        return institutionTxId;
    }

    public String getProviderTransactionId() {
        return providerTransactionId;
    }

    public Instant getRequestStartedAt() {
        return requestStartedAt;
    }

    public FinancialOperationStatus getStatus() {
        return status;
    }
}
