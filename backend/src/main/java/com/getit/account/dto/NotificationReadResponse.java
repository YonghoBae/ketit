package com.getit.account.dto;

import java.time.OffsetDateTime;

/**
 * 읽음 처리의 응답.
 *
 * <p>이미 읽은 알림이면 <b>처음 읽은 시각</b>이 그대로 돌아온다({@code ACC-NOTIF-001} 자연 멱등).
 */
public record NotificationReadResponse(Long id, OffsetDateTime readAt, long unreadCount) {
}
