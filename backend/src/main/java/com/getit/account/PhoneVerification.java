package com.getit.account;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 휴대전화 인증 시도 1건. 스키마 정본은 docs/erd/getit-erd.md §3.20이다.
 *
 * <p><b>코드 원문은 저장하지 않는다</b> — 해시만 둔다({@code ACC-PHONE-002}). 6자리라 엔트로피가
 * 낮으므로 시도 횟수 제한(5회)이 실질적인 보호 장치이고, 그래서 {@code attempt_count}는
 * 실패해도 반드시 커밋되어야 한다({@link PhoneVerificationService} 참고).
 *
 * <p>{@code consumed_at}이 채워지는 경로는 셋이다 — 검증 성공, 5회 실패로 폐기, 같은 사용자가
 * 새 코드를 요청해 교체. 어느 쪽이든 그 행으로는 더 이상 검증할 수 없다.
 */
@Entity
@Table(name = "phone_verification")
public class PhoneVerification extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "phone_number", nullable = false, length = 20)
    private String phoneNumber;

    @Column(name = "code_hash", nullable = false, length = 100)
    private String codeHash;

    /** 발급 후 3분({@code ACC-PHONE-002}). */
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "attempt_count", nullable = false)
    private int attemptCount;

    @Column(name = "consumed_at")
    private Instant consumedAt;

    protected PhoneVerification() {
    }

    private PhoneVerification(Long userId, String phoneNumber, String codeHash, Instant expiresAt) {
        this.userId = userId;
        this.phoneNumber = phoneNumber;
        this.codeHash = codeHash;
        this.expiresAt = expiresAt;
    }

    public static PhoneVerification issue(
            Long userId, String phoneNumber, String codeHash, Instant expiresAt) {
        return new PhoneVerification(userId, phoneNumber, codeHash, expiresAt);
    }

    /** 소진한다. 성공·폐기·교체가 모두 이 한 값을 쓴다. */
    public void consume(Instant at) {
        if (consumedAt == null) {
            consumedAt = at;
        }
    }

    public boolean isConsumed() {
        return consumedAt != null;
    }

    public boolean isExpired(Instant at) {
        return !expiresAt.isAfter(at);
    }

    /** 남은 시도 횟수. 0이면 정답을 넣어도 통과하지 않는다. */
    public int remainingAttempts() {
        return Math.max(0, PhoneVerificationService.MAX_ATTEMPTS - attemptCount);
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    /** 비노출. 대조는 이 패키지 안에서만 한다. */
    String codeHash() {
        return codeHash;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public int getAttemptCount() {
        return attemptCount;
    }
}
