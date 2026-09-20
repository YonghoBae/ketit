package com.getit.notify;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationChannelSettingRepository
        extends JpaRepository<NotificationChannelSetting, NotificationChannelSetting.Key> {

    Optional<NotificationChannelSetting> findByUserIdAndChannel(Long userId, String channel);
}
