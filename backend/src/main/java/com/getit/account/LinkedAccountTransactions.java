package com.getit.account;

import com.getit.account.dto.LinkAccountRequest;
import com.getit.account.dto.LinkedAccountResponse;
import com.getit.contract.AccountAuthGateway.AccountHolder;
import com.getit.contract.NotificationService;
import com.getit.contract.ProviderOutcome;
import com.getit.finance.FinancialOperation;
import com.getit.finance.FinancialOperationRepository;
import com.getit.finance.OperationType;
import com.getit.finance.OwnerType;
import java.time.Instant;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@link LinkedAccountService}가 외부 호출 사이사이에 커밋하는 짧은 트랜잭션들.
 *
 * <p><b>이 클래스가 따로 있는 이유는 커밋 시점 때문이다.</b> SSAFY 금융망에는 멱등 보장이 없어
 * 마커를 <b>호출 전에</b> 커밋해야 하는데({@code trade-api.md} §1.7 (2)), 호출자와 같은
 * 트랜잭션 안에 있으면 그 커밋이 호출 뒤로 밀려 의미가 사라진다. 그래서 전부
 * {@link Propagation#REQUIRES_NEW}이고 메서드 하나가 커밋 하나다.
 *
 * <p>여기서 제공자를 부르지 않는다. 이 클래스는 DB만 만진다.
 */
@Component
public class LinkedAccountTransactions {

    private final LinkedAccountRepository linkedAccountRepository;
    private final FinancialOperationRepository operationRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public LinkedAccountTransactions(
            LinkedAccountRepository linkedAccountRepository,
            FinancialOperationRepository operationRepository,
            UserRepository userRepository,
            NotificationService notificationService) {
        this.linkedAccountRepository = linkedAccountRepository;
        this.operationRepository = operationRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    @Transactional(readOnly = true)
    public String currentUserKey(Long userId) {
        return userRepository.findById(userId).map(User::getSsafyUserKey).orElse(null);
    }

    @Transactional(readOnly = true)
    public String emailOf(Long userId) {
        return userRepository.findById(userId).orElseThrow().getEmail();
    }

    /** 제공자 사용자 키를 보관한다. 가입이 아니라 <b>최초 계좌 연결</b> 시점이다({@code ACC-BANK-002}). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void storeUserKey(Long userId, String userKey) {
        userRepository.findById(userId).orElseThrow().linkSsafyUserKey(userKey);
    }

    /** 인증 전 행을 커밋한다. 예금주 조회보다 <b>앞선다</b>(trade-api.md §2 부수효과 2). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Long createPending(Long userId, LinkAccountRequest request) {
        return linkedAccountRepository.save(LinkedAccount.pending(
                userId, request.bankCode(), request.accountNo(), request.holderName())).getId();
    }

    /** 금융망 응답으로 예금주·은행 코드를 확정한다. 사용자 입력을 이긴다({@code AC-ACC-BANK-002}). */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void applyHolder(Long accountId, AccountHolder holder) {
        linkedAccountRepository.findById(accountId).orElseThrow()
                .applyProviderHolder(holder.bankCode(), holder.holderName());
    }

    /**
     * 마커를 {@code PREPARED}로 만들고 곧바로 {@code STARTED}로 옮겨 커밋한다.
     *
     * <p><b>이 커밋이 끝난 뒤에만 외부 호출이 나간다.</b> 응답을 잃어도 이 행이 "보냈다"를
     * 증언하므로 재송금하지 않고 조회·검증 실패 사유로 판별한다.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public FinancialOperation startOperation(
            Long accountId, OperationType operationType, Long parentOperationId) {

        FinancialOperation operation = FinancialOperation.prepared(
                OwnerType.LINKED_ACCOUNT, accountId, operationType, parentOperationId);
        operation.start(Instant.now());
        return operationRepository.save(operation);
    }

    /** 호출 결과를 마커에 남긴다. {@code UNKNOWN}은 관리자 대사({@code S15P21B105-42})가 해소한다. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void settleOperation(Long operationId, ProviderOutcome outcome) {
        FinancialOperation operation = operationRepository.findById(operationId).orElseThrow();
        switch (outcome) {
            case SUCCEEDED -> operation.succeed(null);
            case FAILED -> operation.fail();
            case UNKNOWN -> operation.markUnknown();
        }
    }

    /**
     * 인증을 확정하고 <b>같은 트랜잭션에서</b> 기존 인증 계좌를 지운다({@code ACC-BANK-004}).
     *
     * <p>한 트랜잭션이어야 인증 완료 계좌가 0건이거나 2건인 순간이 생기지 않는다. 기존 행은
     * <b>지우지 않고</b> 인증만 해제한다 — {@code settlement.linked_account_id}가 그 행을 FK로
     * 참조하므로, 그 계좌로 이미 나간 정산이 있으면 삭제가 막힌다({@code AC-ACC-BANK-004}가
     * 교체 전 정산이 A로 실행된 경우를 명시한다). 남은 행은 {@code pending}으로 보이며 사용자가
     * 다시 인증할 수 있다.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public LinkedAccountResponse markVerified(Long accountId) {
        LinkedAccount account = linkedAccountRepository.findById(accountId).orElseThrow();
        linkedAccountRepository.findFirstByUserIdAndVerifiedAtIsNotNull(account.getUserId())
                .filter(previous -> !previous.getId().equals(accountId))
                .ifPresent(LinkedAccount::unverify);
        account.verify(Instant.now());

        // 알림은 이 트랜잭션 안에서 저장하고, 채널 발송은 트랜잭션 밖 스케줄러가 한다
        // (trade-api.md §2 부수효과 3, AP-NOTIFY-001). notify(...)는 그 저장만 하고 반환하므로
        // 여기서 그냥 부른다.
        notificationService.notify(account.getUserId(), "LINKED_ACCOUNT_VERIFIED", accountId,
                "계좌 인증이 완료되었습니다",
                "정산 대금은 이 계좌로 입금됩니다. 마이페이지에서 확인할 수 있습니다.",
                // 프론트에 연결계좌 전용 화면이 아직 없다(App.tsx). 마이페이지로 보낸다.
                "/my");
        return LinkedAccountResponse.from(account);
    }

    @Transactional(readOnly = true)
    public LinkedAccountResponse read(Long accountId) {
        return LinkedAccountResponse.from(
                linkedAccountRepository.findById(accountId).orElseThrow());
    }
}
