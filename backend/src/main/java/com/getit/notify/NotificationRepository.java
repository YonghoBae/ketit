package com.getit.notify;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code notification} 저장소. 조회 축은 {@code ix_notification_user (user_id, created_at)}다.
 */
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    /** 그 회원의 안 읽은 알림 수. 현재 페이지가 아니라 전체다(account-api.md §7). */
    long countByUserIdAndReadAtIsNullAndDismissedAtIsNull(Long userId);

    long countByUserIdAndTypeAndReadAtIsNullAndDismissedAtIsNull(Long userId, String type);

    Optional<Notification> findByIdAndUserId(Long id, Long userId);

    /**
     * 본인 알림 한 페이지. 정렬은 {@code created_at DESC, id DESC}이고 커서는 그 축을 따른다.
     *
     * <p>{@code unreadOnly}가 참이면 {@code read_at IS NULL}만 남긴다.
     */
    @Query("""
            select n from Notification n
            where n.userId = :userId
              and n.dismissedAt is null
              and (:unreadOnly = false or n.readAt is null)
              and (
                    :category = 'ALL'
                 or (:category = 'CHAT' and n.type = 'CHAT_MESSAGE_RECEIVED')
                 or (:category = 'TRANSACTION' and n.type <> 'CHAT_MESSAGE_RECEIVED')
              )
              and (
                    :cursorCreatedAt is null
                 or n.createdAt < :cursorCreatedAt
                 or (n.createdAt = :cursorCreatedAt and n.id < :cursorId)
              )
            order by n.createdAt desc, n.id desc
            """)
    List<Notification> findPage(
            @Param("userId") Long userId,
            @Param("unreadOnly") boolean unreadOnly,
            @Param("category") String category,
            @Param("cursorCreatedAt") Instant cursorCreatedAt,
            @Param("cursorId") Long cursorId,
            Limit limit);

    /**
     * 아직 안 읽은 알림에만 읽은 시각을 쓴다.
     *
     * <p><b>처음 읽은 시각을 덮어쓰지 않는 것이 계약이다</b>({@code ACC-NOTIF-001} 자연 멱등).
     * 조건을 문장 안에 두면 같은 알림에 읽음 요청이 동시에 와도 먼저 쓴 값이 남는다.
     *
     * @return 1이면 이 호출이 기록했고, 0이면 이미 읽은 알림이다
     */
    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update Notification n
               set n.readAt = :now
             where n.id = :id
               and n.readAt is null
            """)
    int markReadIfUnread(@Param("id") Long id, @Param("now") Instant now);

    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update Notification n
               set n.readAt = :now
             where n.userId = :userId
               and n.readAt is null
               and n.dismissedAt is null
            """)
    int markAllRead(@Param("userId") Long userId, @Param("now") Instant now);

    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update Notification n
               set n.dismissedAt = :now
             where n.id = :id
               and n.dismissedAt is null
            """)
    int dismiss(@Param("id") Long id, @Param("now") Instant now);
}
