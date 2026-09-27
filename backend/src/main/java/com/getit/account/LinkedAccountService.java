package com.getit.account;

import com.getit.account.dto.LinkAccountRequest;
import com.getit.account.dto.LinkedAccountResponse;
import com.getit.account.dto.LinkedAccountsResponse;
import com.getit.account.dto.VerifyAuthCodeRequest;
import com.getit.common.security.CurrentUserProvider;
import com.getit.contract.AccountAuthGateway;
import com.getit.contract.AccountAuthGateway.AccountHolder;
import com.getit.contract.AccountAuthGateway.CheckResult;
import com.getit.contract.ProviderOutcome;
import com.getit.finance.FinancialOperation;
import com.getit.finance.FinancialOperationRepository;
import com.getit.finance.FinancialOperationStatus;
import com.getit.finance.OperationType;
import com.getit.finance.OwnerType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;

/**
 * 연결계좌 1원 인증. 계약의 정본은 docs/api/trade-api.md §2(두 POST)와 account-api.md §8(GET),
 * 규범 문장은 {@code ACC-BANK-001~004}, 경계는 trade-api.md §1.7 (2)다.
 *
 * <h2>토스 경계와 규칙이 다르다</h2>
 * 카드결제는 {@code Idempotency-Key} 재사용으로 끝나지만 SSAFY 금융망에는 그 보장이 없다.
 * 그래서 mutation({@code openAuth}·{@code checkAuth})은 {@code financial_operation} 마커를
 * {@code PREPARED → STARTED}로 <b>커밋한 뒤에만</b> 발행하고, 응답을 잃으면 재송금하지 않는다.
 * 반면 사용자 키 확보와 예금주 조회는 돈이 움직이지 않고 반복해도 같은 값을 얻으므로 마커가 없다.
 *
 * <h2>이 클래스에 {@code @Transactional}이 없는 이유</h2>
 * <b>외부 호출이 트랜잭션 안에 들어가면 안 되기 때문이다.</b> 커넥션을 쥔 채 제공자를 기다리면
 * 풀이 마르고, 무엇보다 마커 커밋과 외부 호출의 선후가 무너진다. 그래서 트랜잭션은
 * {@link LinkedAccountTransactions}가 짧게 끊어 잡고 이 클래스는 그 사이를 잇기만 한다.
 */
@Service
public class LinkedAccountService {

    /** 입금 적요에 실리는 서비스 상수. 사용자 입력이 아니고 저장하지도 않는다(ERD §3.4). */
    static final String AUTH_TEXT = "GETIT";

    /** {@code ACC-BANK-003}. 이 횟수만큼 실패하면 폐기되어 정답으로도 통과하지 않는다. */
    private static final int MAX_CHECK_FAILURES = 5;

    private final LinkedAccountRepository linkedAccountRepository;
    private final FinancialOperationRepository operationRepository;
    private final LinkedAccountTransactions transactions;
    private final AccountAuthGateway gateway;
    private final CurrentUserProvider currentUserProvider;

    public LinkedAccountService(
            LinkedAccountRepository linkedAccountRepository,
            FinancialOperationRepository operationRepository,
            LinkedAccountTransactions transactions,
            AccountAuthGateway gateway,
            CurrentUserProvider currentUserProvider) {
        this.linkedAccountRepository = linkedAccountRepository;
        this.operationRepository = operationRepository;
        this.transactions = transactions;
        this.gateway = gateway;
        this.currentUserProvider = currentUserProvider;
    }

    /**
     * 계좌를 연결하고 1원 인증을 시작한다.
     *
     * <p>순서가 계약이다(trade-api.md §2 부수효과). 사용자 키 확보 → 행 커밋 → 예금주 조회 →
     * 마커 커밋 → 1원 송금. <b>행을 예금주 조회보다 먼저 커밋한다</b> — 마커의
     * {@code owner_id}가 그 행의 PK이고, 조회가 거절돼도 사용자가 계좌번호를 고쳐 다시 시도할
     * 근거가 남는다.
     */
    public LinkedAccountResponse link(LinkAccountRequest request) {
        return link(currentUserProvider.requireUserId(), request);
    }

    /**
     * 같은 절차를 회원을 지정해 실행한다. 가입 시 데모 계좌 자동 개설이 쓴다
     * ({@code S15P21B105-248}) — 그 시점에는 인증된 요청이 없어 {@link CurrentUserProvider}를
     * 쓸 수 없다. <b>절차와 마커 규율은 위와 완전히 같다</b>; 규칙을 두 벌 두지 않으려고
     * 본문을 여기 한 곳에만 둔다.
     */
    LinkedAccountResponse link(Long userId, LinkAccountRequest request) {
        if (linkedAccountRepository.existsByUserIdAndAccountNo(userId, request.accountNo())) {
            throw LinkedAccountErrors.duplicate();
        }

        // 1. 사용자 키. 마커 없이 부른다 — 재시도해도 같은 값이고 돈이 움직이지 않는다.
        String userKey = transactions.currentUserKey(userId);
        if (userKey == null) {
            userKey = gateway.ensureUserKey(transactions.providerUserId(userId));
            transactions.storeUserKey(userId, userKey);
        }

        // 2. 행을 먼저 커밋한다. 이 상태에서는 정산 이체 대상이 아니다.
        Long accountId = transactions.createPending(userId, request);

        // 3. 예금주 조회. 이것도 조회라 마커가 없다.
        Optional<AccountHolder> holder = gateway.lookupHolder(userKey, request.accountNo());
        if (holder.isEmpty()) {
            throw LinkedAccountErrors.notVerifiable();
        }
        transactions.applyHolder(accountId, holder.get());

        // 4. 마커를 STARTED로 커밋한 뒤에만 1원을 보낸다.
        FinancialOperation marker =
                transactions.startOperation(accountId, OperationType.ACCOUNT_AUTH_OPEN, null);
        ProviderOutcome outcome = gateway.openAuth(
                userKey, marker.getInstitutionTxId(), request.accountNo(), AUTH_TEXT);
        transactions.settleOperation(marker.getId(), outcome);
        if (outcome == ProviderOutcome.UNKNOWN) {
            // 재송금하지 않는다. 도달 여부는 checkAuth의 실패 사유로 판별된다(§2 부수효과 6).
            throw LinkedAccountErrors.providerResultUnknown();
        }
        if (outcome == ProviderOutcome.FAILED) {
            throw LinkedAccountErrors.notVerifiable();
        }
        return transactions.read(accountId);
    }

    /**
     * 인증코드를 검증한다. 성공한 그 순간에만 기존 인증 계좌가 대체된다({@code ACC-BANK-004}).
     *
     * <p>교체를 시작했다는 이유만으로 기존 인증을 비우지 않는다. 비우면 그 사이 진행 중인 정산이
     * 이체할 곳을 잃는다 — 휴대전화 교체와 갈리는 지점이다.
     */
    public LinkedAccountResponse verify(Long linkedAccountId, VerifyAuthCodeRequest request) {
        LinkedAccount account = linkedAccountRepository.findById(linkedAccountId)
                .orElseThrow(LinkedAccountErrors::notFound);
        currentUserProvider.requireOwner(account.getUserId());
        return verify(account.getUserId(), linkedAccountId, request);
    }

    /** {@link #link(Long, LinkAccountRequest)}와 같은 이유로 열어 둔 내부 경로. 소유는 호출자가 안다. */
    LinkedAccountResponse verify(
            Long userId, Long linkedAccountId, VerifyAuthCodeRequest request) {
        LinkedAccount account = linkedAccountRepository.findById(linkedAccountId)
                .orElseThrow(LinkedAccountErrors::notFound);
        if (account.isVerified()) {
            throw LinkedAccountErrors.alreadyVerified();
        }

        List<FinancialOperation> operations = operationRepository
                .findByOwnerTypeAndOwnerIdOrderByIdAsc(OwnerType.LINKED_ACCOUNT, linkedAccountId);
        FinancialOperation open = operations.stream()
                .filter(o -> o.getOperationType() == OperationType.ACCOUNT_AUTH_OPEN)
                .reduce((first, second) -> second)
                .orElseThrow(LinkedAccountErrors::authNotIssued);
        if (countFailedChecks(operations) >= MAX_CHECK_FAILURES) {
            throw LinkedAccountErrors.rateLimited();
        }

        FinancialOperation marker = transactions.startOperation(
                linkedAccountId, OperationType.ACCOUNT_AUTH_CHECK, open.getId());
        CheckResult result = gateway.checkAuth(
                transactions.currentUserKey(userId), marker.getInstitutionTxId(),
                account.getAccountNo(), AUTH_TEXT, request.authCode());
        transactions.settleOperation(marker.getId(), result.outcome());

        return switch (result.outcome()) {
            case SUCCEEDED -> transactions.markVerified(linkedAccountId);
            case UNKNOWN -> throw LinkedAccountErrors.providerResultUnknown();
            case FAILED -> throw switch (result.failure()) {
                case NOT_ISSUED -> LinkedAccountErrors.authNotIssued();
                case EXPIRED -> LinkedAccountErrors.authExpired();
                case MISMATCH -> LinkedAccountErrors.authCodeMismatch();
            };
        };
    }

    /** 본인 계좌 연결 상태. 계좌가 없어도 404가 아니라 둘 다 null인 200이다(account-api.md §8). */
    public LinkedAccountsResponse status() {
        Long userId = currentUserProvider.requireUserId();
        LinkedAccountResponse verified = linkedAccountRepository
                .findFirstByUserIdAndVerifiedAtIsNotNull(userId)
                .map(LinkedAccountResponse::from)
                .orElse(null);
        LinkedAccountResponse pending = linkedAccountRepository
                .findByUserIdAndVerifiedAtIsNullOrderByIdDesc(userId, Limit.of(1))
                .stream()
                .findFirst()
                .map(LinkedAccountResponse::from)
                .orElse(null);
        return new LinkedAccountsResponse(verified, pending);
    }

    /**
     * 이 계좌의 검증 실패 횟수. <b>별도 컬럼을 두지 않는다</b> — 실패한
     * {@code ACCOUNT_AUTH_CHECK} 마커가 이미 그 기록이고, 계좌당 몇 건뿐이다.
     */
    private long countFailedChecks(List<FinancialOperation> operations) {
        return operations.stream()
                .filter(o -> o.getOperationType() == OperationType.ACCOUNT_AUTH_CHECK)
                .filter(o -> o.getStatus() == FinancialOperationStatus.FAILED)
                .count();
    }
}
