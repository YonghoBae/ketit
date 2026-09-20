package com.getit.billing;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

/**
 * 자동결제 카드. 스키마 정본은 docs/erd/getit-erd.md §3.5다.
 *
 * <p><b>카드번호 전체·CVC·유효기간은 저장하지 않는다.</b> 남는 것은 마스킹 번호와 빌링키뿐이고
 * 빌링키도 어떤 응답·로그에 나가지 않는다(trade-api.md §1.8).
 *
 * <p>행이 생기는 순서가 계약이다. {@code billing_key}가 NULL인 채로 먼저 커밋해
 * {@code provider_idempotency_key}를 확보하고, 발급이 확정되면 그때 채운다. 그래서
 * <b>{@code ACTIVE}이면서 아직 쓸 수 없는 창구간이 실제로 존재한다</b>(ERD §3.5).
 *
 * <p>등록이 명확히 실패하면 행을 지우지 않고 {@code REVOKED}로 남긴다 — 감사 흔적을 남기고
 * 요구사항 §3에 없는 중간 상태를 만들지 않기 위해서다.
 */
@Entity
@Table(name = "payment_method")
public class PaymentMethod extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    /** 비노출. 패키지 밖으로 내보내지 않는다. */
    @Column(name = "billing_key", length = 200)
    private String billingKey;

    /**
     * 카드 발급사. <b>제공자가 준 값이다</b> — 등록 확정 시 토스 응답의 {@code card.issuerCode}로
     * 덮어쓴다(두 자리 코드). 사용자가 신고한 값을 믿지 않는다.
     */
    @Column(name = "issuer_code", nullable = false, length = 20)
    private String issuerCode;

    /** 토스가 준 {@code card.cardType}. 한글이다(`신용`·`체크`·`기프트`). 확정 전에는 null이다. */
    @Column(name = "card_type", length = 10)
    private String cardType;

    @Column(name = "masked_number", nullable = false, length = 16)
    private String maskedNumber;

    @Column(nullable = false, length = 30)
    private String alias;

    /** 발급 호출마다 보내는 멱등키. <b>재시도는 항상 같은 값을 재사용한다</b>({@code AP-REG-008}). */
    @Column(name = "provider_idempotency_key", length = 80)
    private String providerIdempotencyKey;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private PaymentMethodStatus status = PaymentMethodStatus.ACTIVE;

    /** 지연 해지의 근거. 영속되므로 서버가 재시작해도 이어진다({@code AP-REG-008}). */
    @Column(name = "revocation_requested_at")
    private Instant revocationRequestedAt;

    @Version
    private int version;

    protected PaymentMethod() {
    }

    private PaymentMethod(
            Long userId, String issuerCode, String maskedNumber, String alias,
            String providerIdempotencyKey) {
        this.userId = userId;
        this.issuerCode = issuerCode;
        this.maskedNumber = maskedNumber;
        this.alias = alias;
        this.providerIdempotencyKey = providerIdempotencyKey;
    }

    /**
     * 발급 전 행. 빌링키는 아직 없고 마스킹 번호는 요청 카드번호로 임시 표기한다 —
     * 발급이 확정되면 제공자가 준 값으로 덮어쓴다.
     */
    public static PaymentMethod pending(
            Long userId, String issuerCode, String maskedNumber, String alias,
            String providerIdempotencyKey) {
        return new PaymentMethod(userId, issuerCode, maskedNumber, alias, providerIdempotencyKey);
    }

    /**
     * 발급 확정. 이 시점부터 에이전트가 이 결제수단을 선택할 수 있다.
     *
     * <p>마스킹 번호·발급사·카드 종류는 제공자가 준 값으로 덮어쓴다. 제공자가 주지 않았으면
     * 임시 값을 그대로 둔다 — 덮어쓸 근거가 없는데 지우면 화면에 빈 칸이 남는다.
     */
    public void activate(
            String issuedBillingKey, String issuedMaskedNumber,
            String issuedIssuerCode, String issuedCardType) {
        this.billingKey = issuedBillingKey;
        if (issuedMaskedNumber != null && !issuedMaskedNumber.isBlank()) {
            this.maskedNumber = issuedMaskedNumber;
        }
        if (issuedIssuerCode != null && !issuedIssuerCode.isBlank()) {
            this.issuerCode = issuedIssuerCode;
        }
        if (issuedCardType != null && !issuedCardType.isBlank()) {
            this.cardType = issuedCardType;
        }
    }

    /** 제공자가 명확히 거절했다. 행을 지우지 않고 흔적으로 남긴다. */
    public void markRegistrationFailed() {
        this.status = PaymentMethodStatus.REVOKED;
    }

    public void changeAlias(String newAlias) {
        this.alias = newAlias;
    }

    /**
     * 카드 교체는 새 멱등키로 새 빌링키를 발급받는다 — 기존 키를 고치는 제공자 API가 없다.
     *
     * <p><b>기존 빌링키와 마스킹 번호는 건드리지 않는다.</b> 발급은 트랜잭션 밖이라 거절되거나
     * 결과를 모를 수 있는데, 그때 쓰던 카드가 이미 지워져 있으면 되돌릴 방법이 없다
     * ({@code REVOKED}에서 나가는 전이가 없다 — ERD §5.7). 새 값은 발급이 성공한 뒤에만 덮는다.
     *
     * <p>그래서 발급이 도는 동안 이 결제수단은 계속 <b>쓸 수 있는 상태</b>다. 그 구간에
     * 승인이 나가면 옛 카드로 긁히는데, 교체가 아직 일어나지 않았으니 그게 맞다. 진행 중인
     * 결제가 있으면 애초에 교체를 막는다({@code AP-PAY-002}).
     */
    public void prepareReissue(String newProviderIdempotencyKey) {
        this.providerIdempotencyKey = newProviderIdempotencyKey;
    }

    /**
     * 해지 확정. 시각도 함께 남긴다 — {@code revocation()}이 {@code COMPLETED}를 돌려주려면
     * 그 값이 있어야 하고, 언제 요청됐는지가 감사 기록이기도 하다.
     */
    public void revoke(Instant at) {
        this.status = PaymentMethodStatus.REVOKED;
        if (revocationRequestedAt == null) {
            this.revocationRequestedAt = at;
        }
    }

    /** 지연 해지. {@code status}는 {@code ACTIVE}로 두고 선택 가능성만 끊는다. */
    public void deferRevocation(Instant at) {
        if (revocationRequestedAt == null) {
            this.revocationRequestedAt = at;
        }
    }

    /** 에이전트가 고를 수 있는가. ERD §3.5의 선택 가능 불변식과 같은 조건이다. */
    public boolean isSelectable() {
        return status == PaymentMethodStatus.ACTIVE
                && billingKey != null
                && revocationRequestedAt == null;
    }

    public Revocation revocation() {
        if (status == PaymentMethodStatus.REVOKED) {
            return revocationRequestedAt == null ? Revocation.NONE : Revocation.COMPLETED;
        }
        return revocationRequestedAt == null ? Revocation.NONE : Revocation.DEFERRED;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getIssuerCode() {
        return issuerCode;
    }

    public String getCardType() {
        return cardType;
    }

    public String getMaskedNumber() {
        return maskedNumber;
    }

    public String getAlias() {
        return alias;
    }

    public PaymentMethodStatus getStatus() {
        return status;
    }

    public int getVersion() {
        return version;
    }

    /** 비노출 값. 같은 패키지의 제공자 호출에서만 읽는다. */
    String billingKey() {
        return billingKey;
    }

    String providerIdempotencyKey() {
        return providerIdempotencyKey;
    }

    Instant revocationRequestedAt() {
        return revocationRequestedAt;
    }
}
