package com.getit.notify;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.security.CurrentUserProvider;
import com.getit.notify.dto.NotificationSettingResponse;
import com.getit.notify.dto.NotificationSettingUpdateRequest;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 채널 설정 조회·변경. 정본은 {@code ACC-PUSH-003}이다.
 *
 * <p><b>행이 없으면 꺼짐이다.</b> 조회는 없는 행을 만들지 않는다 — 조회가 쓰기를 하면
 * 읽기 트랜잭션 가정이 깨지고, 한 번도 설정하지 않은 회원의 행이 무의미하게 쌓인다.
 */
@Service
public class NotificationSettingService {

    private final NotificationChannelSettingRepository settings;
    private final CurrentUserProvider currentUserProvider;

    public NotificationSettingService(NotificationChannelSettingRepository settings,
            CurrentUserProvider currentUserProvider) {
        this.settings = settings;
        this.currentUserProvider = currentUserProvider;
    }

    @Transactional(readOnly = true)
    public NotificationSettingResponse current() {
        Long userId = currentUserProvider.requireUserId();
        boolean sms = settings
                .findByUserIdAndChannel(userId, NotificationChannelSetting.SMS)
                .map(NotificationChannelSetting::isEnabled)
                .orElse(false);
        return new NotificationSettingResponse(sms);
    }

    @Transactional
    public NotificationSettingResponse update(NotificationSettingUpdateRequest request) {
        if (request.sms() == null) {
            throw ApiException.validation(List.of(new FieldErrorItem(
                    "sms", "REQUIRED", "sms는 true 또는 false여야 합니다.")));
        }
        Long userId = currentUserProvider.requireUserId();
        Instant now = Instant.now();
        settings.findByUserIdAndChannel(userId, NotificationChannelSetting.SMS)
                .ifPresentOrElse(
                        setting -> setting.change(request.sms(), now),
                        () -> settings.save(NotificationChannelSetting.of(
                                userId, NotificationChannelSetting.SMS, request.sms(), now)));
        return new NotificationSettingResponse(request.sms());
    }
}
