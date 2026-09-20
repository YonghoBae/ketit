package com.getit.account;

import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * {@code user_session} 저장소. 조회 축은 {@code ux_user_session_token}이다.
 */
public interface UserSessionRepository extends JpaRepository<UserSession, Long> {

    Optional<UserSession> findByRefreshTokenHash(String refreshTokenHash);

    /**
     * 아직 살아 있는 세션만 폐기한다. <b>폐기의 승자를 이 한 문장이 정한다.</b>
     *
     * <p>엔터티 세터로 바꾸면 같은 토큰으로 동시에 들어온 갱신 두 건이 모두
     * {@code revoked_at IS NULL}을 보고 각자 새 세션을 발급한다 — 탈취된 토큰의 재사용을
     * 막겠다는 회전({@code ACC-AUTH-006})이 그 창에서 무력해진다. 조건부 UPDATE로 바꾸면
     * 갱신 행 수가 1인 쪽만 계속 진행한다.
     *
     * @return 1이면 이 호출이 폐기했고, 0이면 이미 폐기된 세션이다
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update UserSession s
               set s.revokedAt = :now
             where s.id = :id
               and s.revokedAt is null
            """)
    int revokeIfLive(@Param("id") Long id, @Param("now") Instant now);

    /**
     * 그 회원의 살아 있는 세션을 전부 폐기한다.
     *
     * <p>비밀번호 재설정이 쓴다({@code ACC-AUTH-008}). 폐기하지 않으면 비밀번호를 바꾼
     * 의미가 없다 — 훔친 쪽이 이미 쥔 리프레시 토큰으로 계속 들어온다. 엔터티를 하나씩
     * 돌지 않고 한 문장으로 하는 것은 {@link #revokeIfLive}와 같은 이유다.
     *
     * @return 실제로 폐기된 세션 수
     */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update UserSession s
               set s.revokedAt = :now
             where s.userId = :userId
               and s.revokedAt is null
            """)
    int revokeAllLive(@Param("userId") Long userId, @Param("now") Instant now);
}
