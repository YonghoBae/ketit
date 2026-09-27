package com.getit.notify.dto;

import java.util.List;

/**
 * 알림함 목록. 커서 세 필드에 {@code unreadCount}를 더한 형태다(account-api.md §7).
 *
 * @param unreadCount 그 회원의 안 읽은 알림 <b>전체</b> 개수. 현재 페이지에 한정되지 않는다
 */
public record NotificationListResponse(
        List<NotificationItem> items, String nextCursor, boolean hasNext, long unreadCount,
        long unreadTransactionCount, long unreadChatCount) {
}
