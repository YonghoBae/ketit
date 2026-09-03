package com.getit.account;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * {@code user} 저장소.
 */
public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    /**
     * 그 번호를 이미 인증한 <b>다른</b> 계정이 있는지({@code ACC-PHONE-003}).
     *
     * <p>DB 유니크 제약이 아니라 애플리케이션이 강제한다 — 유일성이 {@code phone_verified_at}이
     * non-null인 행에만 적용되기 때문이다(ERD §3.1).
     */
    boolean existsByPhoneNumberAndPhoneVerifiedAtIsNotNullAndIdNot(String phoneNumber, Long id);

    boolean existsByNickname(String nickname);
}
