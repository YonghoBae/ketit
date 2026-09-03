package com.getit.account;

import com.getit.account.dto.NotificationListResponse;
import com.getit.account.dto.NotificationReadResponse;
import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.web.QueryParameters;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 알림함 API. 계약의 정본은 docs/api/account-api.md §7이다.
 *
 * <p>알림 삭제와 읽음 취소는 <b>만들지 않는다</b>({@code ACC-NOTIF-001}). 그 경로 호출은 404다.
 */
@RestController
@RequestMapping("/api/notifications")
@Tag(name = "알림함", description = "본인 알림 조회와 읽음 표시")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    @Operation(summary = "알림 목록",
            description = "최신순입니다. 조회는 읽음 처리를 하지 않으며 unreadCount는 전체 안 읽은 수입니다.")
    public NotificationListResponse list(
            @Parameter(description = "true면 안 읽은 알림만. 기본 false")
            @RequestParam(required = false) String unreadOnly,
            CursorPageRequest page,
            HttpServletRequest request) {
        QueryParameters.requireOnly(request, "unreadOnly", "cursor", "limit");
        return notificationService.list(parseUnreadOnly(unreadOnly), page);
    }

    @PostMapping("/{notificationId}/read")
    @Operation(summary = "읽음 표시",
            description = "이미 읽은 알림도 200이며 처음 읽은 시각을 덮어쓰지 않습니다.")
    public NotificationReadResponse markRead(@PathVariable Long notificationId) {
        return notificationService.markRead(notificationId);
    }

    /**
     * {@code unreadOnly}를 직접 읽는다. 스프링 기본 바인딩에 맡기면 boolean이 아닌 값이 400으로
     * 나가지만, §7은 <b>422</b>로 규정한다 — 스키마에 있는 필드의 값 문제이기 때문이다.
     */
    private static boolean parseUnreadOnly(String raw) {
        if (raw == null || raw.isBlank()) {
            return false;
        }
        String value = raw.trim();
        if ("true".equalsIgnoreCase(value)) {
            return true;
        }
        if ("false".equalsIgnoreCase(value)) {
            return false;
        }
        throw ApiException.validation(List.of(new FieldErrorItem(
                "unreadOnly", "NOT_A_BOOLEAN", "unreadOnly는 true 또는 false여야 합니다.")));
    }
}
