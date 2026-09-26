package com.getit.notify;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 웹 알림 1건. 스키마 정본은 docs/erd/getit-erd.md §3.14다.
 *
 * <p><b>이 엔터티를 만드는 곳은 {@link NotificationPublisher} 하나다.</b> 알림 저장과 커밋
 * 이후 SMS 발송은 {@link com.getit.contract.NotificationService}가 소유하고,
 * {@link NotificationService}는 저장된 알림을 읽고 읽음 표시만 한다(account-api.md §7).
 *
 * <p>{@code read_at}은 그 회원이 읽은 시각일 뿐 발송 여부와 무관하다. 사용자의 삭제는
 * 발송 원본을 지우지 않고 {@code dismissed_at}으로 알림함에서만 숨긴다.
 */
@Entity
@Table(name = "notification")
public class Notification extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false, length = 40)
    private String type;

    /** 관련 리소스의 PK(주로 {@code order.id}·{@code agent.id})이며 논리 참조다. FK가 아니다. */
    @Column(name = "ref_id")
    private Long refId;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 500)
    private String body;

    /**
     * 눌렀을 때 열 화면 경로. 발행 시점에 호출자가 넘긴 값을 그대로 저장한다 — 가격제안처럼
     * {@code refId}만으로는 화면을 알 수 없는 종류가 있어서다(제안 번호로는 매물을 모른다).
     * 이 컬럼 이전 알림과 경로 없이 발행한 알림은 {@code null}이다.
     */
    @Column(length = 255)
    private String path;

    @Column(name = "read_at")
    private Instant readAt;

    @Column(name = "dismissed_at")
    private Instant dismissedAt;

    protected Notification() {
    }

    /**
     * 알림 1건을 만든다. <b>이 영역 밖에서 부르지 않는다</b> — 발행 경로는
     * {@link com.getit.contract.NotificationService} 구현 하나뿐이고, 커밋 경계 규칙이
     * 거기 모여 있다.
     */
    static Notification create(Long userId, String type, Long refId, String title, String body,
            String path) {
        Notification notification = new Notification();
        notification.userId = userId;
        notification.type = type;
        notification.refId = refId;
        notification.title = title;
        notification.body = body;
        notification.path = path;
        return notification;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getType() {
        return type;
    }

    public Long getRefId() {
        return refId;
    }

    public String getTitle() {
        return title;
    }

    public String getBody() {
        return body;
    }

    public String getPath() {
        return path;
    }

    public Instant getReadAt() {
        return readAt;
    }

    public Instant getDismissedAt() {
        return dismissedAt;
    }
}
