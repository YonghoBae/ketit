package com.getit.notify;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.Instant;
import java.util.Objects;

/**
 * 회원별 알림 수단 on/off. 스키마 정본은 docs/erd/getit-erd.md다.
 *
 * <p><b>행이 없으면 꺼짐이다</b>({@code ACC-PUSH-003}). 그래서 "SMS 기본 꺼짐"이 스키마 기본값도
 * 코드 상수도 없이 성립한다 — 기본값을 두 곳에 적으면 반드시 갈라진다.
 *
 * <p>{@code WEB_PUSH}는 이 테이블에 넣지 않는다. 웹 푸시의 켜짐 여부는 {@link PushSubscription}
 * 행의 존재가 말한다. 둘 다 두면 어긋날 때 어느 쪽이 참인지 정할 수 없다.
 */
@Entity
@Table(name = "notification_channel_setting")
@IdClass(NotificationChannelSetting.Key.class)
public class NotificationChannelSetting {

    /** 이 테이블에 들어오는 유일한 채널. 값 목록의 정본은 ERD §3이다. */
    public static final String SMS = "SMS";

    @Id
    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Id
    @Column(nullable = false, length = 20)
    private String channel;

    @Column(nullable = false)
    private boolean enabled;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected NotificationChannelSetting() {
    }

    public static NotificationChannelSetting of(Long userId, String channel, boolean enabled,
            Instant now) {
        NotificationChannelSetting setting = new NotificationChannelSetting();
        setting.userId = userId;
        setting.channel = channel;
        setting.enabled = enabled;
        setting.updatedAt = now;
        return setting;
    }

    void change(boolean enabled, Instant now) {
        this.enabled = enabled;
        this.updatedAt = now;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public Long getUserId() {
        return userId;
    }

    public String getChannel() {
        return channel;
    }

    /** 복합 PK. `@IdClass`가 요구한다. */
    public static class Key implements Serializable {
        private Long userId;
        private String channel;

        public Key() {
        }

        public Key(Long userId, String channel) {
            this.userId = userId;
            this.channel = channel;
        }

        @Override
        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof Key key)) {
                return false;
            }
            return Objects.equals(userId, key.userId) && Objects.equals(channel, key.channel);
        }

        @Override
        public int hashCode() {
            return Objects.hash(userId, channel);
        }
    }
}
