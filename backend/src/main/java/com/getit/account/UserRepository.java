package com.getit.account;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * {@code user} 저장소.
 */
public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    boolean existsByNickname(String nickname);
}
