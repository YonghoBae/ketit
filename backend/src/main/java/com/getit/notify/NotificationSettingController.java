package com.getit.notify;

import com.getit.notify.dto.NotificationSettingResponse;
import com.getit.notify.dto.NotificationSettingUpdateRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 알림 수단 설정 API. 계약의 정본은 docs/api/account-api.md다.
 *
 * <p>경로가 {@code /api/users/me} 아래인 이유는 이것이 회원 자신의 설정이고, 이 리포가
 * 본인 리소스를 그 아래에 두기 때문이다({@code /api/users/me/points}와 같다).
 */
@RestController
@RequestMapping("/api/users/me/notification-settings")
@Tag(name = "알림 설정", description = "알림 수단 켜기/끄기")
public class NotificationSettingController {

    private final NotificationSettingService settingService;

    public NotificationSettingController(NotificationSettingService settingService) {
        this.settingService = settingService;
    }

    @GetMapping
    @Operation(summary = "알림 수단 조회",
            description = "설정한 적이 없으면 sms는 false입니다. 웹 푸시 상태는 브라우저가 직접 확인합니다.")
    public NotificationSettingResponse current() {
        return settingService.current();
    }

    @PatchMapping
    @Operation(summary = "알림 수단 변경", description = "sms만 바꿀 수 있습니다.")
    public NotificationSettingResponse update(
            @RequestBody NotificationSettingUpdateRequest request) {
        return settingService.update(request);
    }
}
