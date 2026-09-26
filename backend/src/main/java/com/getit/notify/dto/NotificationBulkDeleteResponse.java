package com.getit.notify.dto;

/** 읽은 알림 일괄 숨김 결과. {@code deletedCount}는 이번 호출이 숨긴 개수다({@code ACC-NOTIF-002}). */
public record NotificationBulkDeleteResponse(long deletedCount, long unreadCount) {
}
