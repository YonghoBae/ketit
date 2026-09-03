package com.getit.account;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 알림함의 도메인 오류. 정본은 docs/api/account-api.md §7이다.
 */
public final class NotificationErrors {

    private NotificationErrors() {
    }

    /** 그런 알림이 없다. 타인의 알림은 404가 아니라 403이다(escrow §1.2 (c)). */
    public static ApiException notificationNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "NOTIFICATION_NOT_FOUND",
                "알림을 찾을 수 없습니다.");
    }
}
