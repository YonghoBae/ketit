package com.getit.account;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code phone_verification} 저장소.
 */
public interface PhoneVerificationRepository extends JpaRepository<PhoneVerification, Long> {

    /** 같은 사용자의 아직 살아 있는 인증 요청. 새 코드를 발급할 때 전부 폐기한다. */
    List<PhoneVerification> findByUserIdAndConsumedAtIsNull(Long userId);

    Optional<PhoneVerification> findByIdAndUserId(Long id, Long userId);

    /** 그 사용자가 최근 {@code since} 이후에 발급받은 요청 수. 발송 남용 차단에 쓴다. */
    long countByUserIdAndCreatedAtAfter(Long userId, Instant since);

    /**
     * 실패 1회를 기록하고, 그 결과가 상한에 닿으면 같은 문장에서 폐기한다.
     *
     * <p><b>한 문장인 것이 요점이다.</b> 실패 응답은 예외로 나가고 예외는 트랜잭션을 되돌리므로,
     * 시도 횟수를 호출자의 트랜잭션 안에서 올리면 롤백과 함께 사라진다. 그러면 5회 제한이
     * 성립하지 않는다({@code ACC-PHONE-002}). 이 메서드는 자기 트랜잭션에서 커밋된다.
     */
    @Transactional
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
            update phone_verification
               set consumed_at = case
                       when attempt_count + 1 >= :maxAttempts then :now
                       else consumed_at
                   end,
                   attempt_count = attempt_count + 1
             where id = :id
               and consumed_at is null
            """, nativeQuery = true)
    int recordFailedAttempt(
            @Param("id") Long id,
            @Param("maxAttempts") int maxAttempts,
            @Param("now") Instant now);
}
