package com.getit.account;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 판매자 정산 수취 계좌 1건. 스키마 정본은 docs/erd/getit-erd.md §3.4다.
 *
 * <p><b>{@code verified_at}이 NULL이면 정산 이체 대상이 아니다.</b> 환불은 토스페이먼츠 카드
 * 취소이므로 이 테이블과 무관하다({@code AP-PAY-011}) — 구매자는 계좌를 연결할 필요가 없다.
 *
 * <p>인증의 {@code authText}는 서비스 상수이고 {@code authCode}는 사용자 입력이므로 <b>둘 다
 * 저장하지 않는다</b>(trade-api.md §1.8). 인증 후에는 값이 바뀌지 않고 연결·해지만 있으므로
 * {@code version}도 두지 않는다.
 */
@Entity
@Table(name = "linked_account")
public class LinkedAccount extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    /** 사용자 입력이 아니라 예금주 조회 응답에서 받는다(ERD §3.4). */
    @Column(name = "bank_code", nullable = false, length = 3)
    private String bankCode;

    @Column(name = "account_no", nullable = false, length = 16)
    private String accountNo;

    /** 예금주 조회 응답 {@code userName}. 사용자 지정값은 반영되지 않는다({@code AC-ACC-BANK-002}). */
    @Column(name = "holder_name", nullable = false, length = 60)
    private String holderName;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    protected LinkedAccount() {
    }

    /**
     * 인증 전 상태로 만든다. 예금주 조회 <b>전에</b> 커밋하는 것이 계약이므로(trade-api.md §2
     * 부수효과 2단계) 이 시점의 {@code bankCode}·{@code holderName}은 사용자 입력이고,
     * 조회가 끝나면 {@link #applyProviderHolder}가 덮어쓴다.
     */
    static LinkedAccount pending(Long userId, String bankCode, String accountNo, String holderName) {
        LinkedAccount account = new LinkedAccount();
        account.userId = userId;
        account.bankCode = bankCode;
        account.accountNo = accountNo;
        account.holderName = holderName;
        return account;
    }

    /** 금융망 응답으로 예금주와 은행 코드를 확정한다. 사용자 입력을 이긴다. */
    void applyProviderHolder(String bankCode, String holderName) {
        this.bankCode = bankCode;
        this.holderName = holderName;
    }

    /** 인증 완료. <b>이 시점부터</b> 정산 이체 대상이다({@code ACC-BANK-002}). */
    void verify(Instant at) {
        this.verifiedAt = at;
    }

    /**
     * 인증을 해제한다. <b>새 계좌가 검증을 통과한 순간에만</b> 이전 계좌에 부른다
     * ({@code ACC-BANK-004}).
     *
     * <p>행을 지우지 않는 이유는 {@code settlement.linked_account_id}가 이 행을 FK로 참조하기
     * 때문이다. 그 계좌로 이미 나간 정산이 있으면 삭제가 막히고, 없더라도 지난 이체의 수취처를
     * 잃는다({@code AC-ACC-BANK-004}는 교체 전 정산이 A로 실행된 경우를 명시한다).
     */
    void unverify() {
        this.verifiedAt = null;
    }

    boolean isVerified() {
        return verifiedAt != null;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getBankCode() {
        return bankCode;
    }

    public String getAccountNo() {
        return accountNo;
    }

    public String getHolderName() {
        return holderName;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }
}
