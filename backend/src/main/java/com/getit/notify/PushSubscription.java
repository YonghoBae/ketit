package com.getit.notify;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 기기 하나의 웹 푸시 구독. 스키마 정본은 docs/erd/getit-erd.md다.
 *
 * <p>{@code endpoint}가 유니크다. 브라우저는 재구독 시 같은 값을 주므로 그때는 행을 새로 만들지
 * 않고 소유 회원만 갱신한다({@code ACC-PUSH-001}). 기기를 다른 계정이 쓰면 소유자가 바뀐다.
 *
 * <p>{@code p256dh}와 {@code auth}는 브라우저가 만든 본문 암호화 재료다. 제공자 비밀값은 아니지만
 * 응답에 나갈 이유가 없어 API 노출을 두지 않는다.
 */
@Entity
@Table(name = "push_subscription")
public class PushSubscription extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 512)
    private String endpoint;

    @Column(nullable = false, length = 255)
    private String p256dh;

    @Column(nullable = false, length = 64)
    private String auth;

    @Column(name = "installation_id", length = 64)
    private String installationId;

    protected PushSubscription() {
    }

    public static PushSubscription create(Long userId, String endpoint, String p256dh, String auth) {
        return create(userId, endpoint, p256dh, auth, null);
    }

    public static PushSubscription create(Long userId, String endpoint, String p256dh, String auth,
            String installationId) {
        PushSubscription subscription = new PushSubscription();
        subscription.userId = userId;
        subscription.endpoint = endpoint;
        subscription.p256dh = p256dh;
        subscription.auth = auth;
        subscription.installationId = installationId;
        return subscription;
    }

    void reassign(Long userId, String installationId, String p256dh, String auth) {
        this.userId = userId;
        this.installationId = installationId;
        this.p256dh = p256dh;
        this.auth = auth;
    }

    void replaceEndpoint(String endpoint, String p256dh, String auth) {
        this.endpoint = endpoint;
        this.p256dh = p256dh;
        this.auth = auth;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getEndpoint() {
        return endpoint;
    }

    public String getP256dh() {
        return p256dh;
    }

    public String getAuth() {
        return auth;
    }

    public String getInstallationId() {
        return installationId;
    }
}
