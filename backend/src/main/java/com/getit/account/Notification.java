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
 * 웹 알림 1건. 스키마 정본은 docs/erd/getit-erd.md §3.14다.
 *
 * <p><b>이 엔터티를 만드는 것은 이 영역이 아니다.</b> 알림 저장과 커밋 이후 SMS 발송은
 * {@code S15P21B105-23}({@link com.getit.contract.NotificationService})이 소유하며, 여기서는
 * 저장된 알림을 읽고 읽음 표시만 한다(account-api.md §7).
 *
 * <p>{@code read_at}은 그 회원이 읽은 시각일 뿐 발송 여부와 무관하다. 삭제와 읽음 취소는
 * 만들지 않으므로 {@code version}도 {@code updated_at}도 없다({@code ACC-NOTIF-001}).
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

    @Column(name = "read_at")
    private Instant readAt;

    protected Notification() {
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

    public Instant getReadAt() {
        return readAt;
    }
}
