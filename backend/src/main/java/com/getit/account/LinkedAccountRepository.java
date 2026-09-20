package com.getit.account;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * {@code linked_account} 저장소. 조회 축은 {@code ix_linked_account_verified (user_id, verified_at)}다.
 */
public interface LinkedAccountRepository extends JpaRepository<LinkedAccount, Long> {

    /** 중복 연결 판정({@code ux_linked_account_user_no}). */
    boolean existsByUserIdAndAccountNo(Long userId, String accountNo);

    /**
     * 그 회원의 인증 완료 계좌. <b>최대 1건이다</b>({@code ACC-BANK-001}) — 교체가
     * 검증 통과 시점에 원자적으로 일어나므로 2건이 되는 순간이 없다.
     */
    Optional<LinkedAccount> findFirstByUserIdAndVerifiedAtIsNotNull(Long userId);

    /** 인증 진행 중 계좌 중 가장 최근 1건. 목록이 아니라 최신 하나만 의미가 있다(account-api.md §8). */
    List<LinkedAccount> findByUserIdAndVerifiedAtIsNullOrderByIdDesc(Long userId, Limit limit);
}
