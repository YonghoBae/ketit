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
 * 리프레시 토큰 하나에 대응하는 세션. 스키마 정본은 docs/erd/getit-erd.md §3.26이다.
 *
 * <p><b>토큰 원문은 저장하지 않는다</b> — 해시만 둔다({@code ACC-AUTH-006}). 해시로 조회해야
 * 하므로 솔트가 매번 달라지는 BCrypt가 아니라 고정 SHA-256을 쓴다({@link AuthService}).
 *
 * <p>수정 대상 컬럼이 {@code revoked_at} 하나뿐이라 {@code version}을 두지 않는다. 폐기는
 * 회전(갱신)과 로그아웃 두 경로에서만 일어나고 둘 다 같은 값을 쓴다.
 */
@Entity
@Table(name = "user_session")
public class UserSession extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "refresh_token_hash", nullable = false, length = 255)
    private String refreshTokenHash;

    /** 발급 후 14일({@code ACC-AUTH-006}). */
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    /** 회전 또는 로그아웃으로 폐기된 시각. 미폐기는 NULL이다. */
    @Column(name = "revoked_at")
    private Instant revokedAt;

    protected UserSession() {
    }

    private UserSession(Long userId, String refreshTokenHash, Instant expiresAt) {
        this.userId = userId;
        this.refreshTokenHash = refreshTokenHash;
        this.expiresAt = expiresAt;
    }

    public static UserSession issue(Long userId, String refreshTokenHash, Instant expiresAt) {
        return new UserSession(userId, refreshTokenHash, expiresAt);
    }

    /** 폐기한다. 이미 폐기된 세션은 시각을 덮어쓰지 않는다 — 로그아웃은 자연 멱등이다. */
    public void revoke(Instant at) {
        if (revokedAt == null) {
            revokedAt = at;
        }
    }

    public boolean isRevoked() {
        return revokedAt != null;
    }

    public boolean isExpired(Instant at) {
        return !expiresAt.isAfter(at);
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getRevokedAt() {
        return revokedAt;
    }
}
