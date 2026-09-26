package com.getit.notify.dto;

import com.getit.notify.Notification;
import com.getit.common.time.Kst;
import java.time.OffsetDateTime;

/**
 * 알림함의 한 항목. 형태의 정본은 docs/api/account-api.md §7이다.
 *
 * <p>{@code body}에는 제공자 원문 payload·카드번호·CVC·기관 인증정보·내부 결제 식별자가 들어가지
 * 않는다(trade-api.md §1.8). 그 규칙을 지키는 지점은 알림을 <b>만드는</b> 쪽이다.
 *
 * <p>{@code path}는 눌렀을 때 열 화면이다. 경로를 저장하기 전 알림은 {@code null}이고, 화면이
 * {@code type}·{@code refId}로 경로를 추측해 물러난다.
 */
public record NotificationItem(
        Long id,
        String type,
        Long refId,
        String title,
        String body,
        String path,
        OffsetDateTime readAt,
        OffsetDateTime createdAt) {

    public static NotificationItem of(Notification notification) {
        return new NotificationItem(
                notification.getId(),
                notification.getType(),
                notification.getRefId(),
                notification.getTitle(),
                notification.getBody(),
                notification.getPath(),
                Kst.at(notification.getReadAt()),
                Kst.at(notification.getCreatedAt()));
    }
}
