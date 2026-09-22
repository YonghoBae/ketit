package com.getit.finance.ssafy;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.contract.AccountAuthGateway;
import com.getit.contract.ProviderOutcome;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * 1원 계좌 인증. 계약은 docs/integrations/ssafy-card-payment-contract.md,
 * 호출자는 {@code com.getit.account.LinkedAccountService}({@code S15P21B105-41})다.
 *
 * <p>Header {@code userKey}는 <b>대상 계좌 소유자(판매자)의</b> 키다. 플랫폼 키를 쓰는
 * {@link SsafyBankTransferGateway}와 갈리는 지점이다.
 */
class SsafyAccountAuthGateway implements AccountAuthGateway {

    private static final Logger log = LoggerFactory.getLogger(SsafyAccountAuthGateway.class);

    private static final String MEMBER_PATH = "/member";
    private static final String MEMBER_SEARCH_PATH = "/member/search";
    private static final String HOLDER_PATH =
            "/edu/demandDeposit/inquireDemandDepositAccountHolderName";
    private static final String OPEN_AUTH_PATH = "/edu/accountAuth/openAccountAuth";
    private static final String CREATE_ACCOUNT_PATH =
            "/edu/demandDeposit/createDemandDepositAccount";
    private static final String DEPOSIT_PATH =
            "/edu/demandDeposit/updateDemandDepositAccountDeposit";
    private static final String HISTORY_PATH =
            "/edu/demandDeposit/inquireTransactionHistoryList";
    private static final String CHECK_AUTH_PATH = "/edu/accountAuth/checkAuthCode";

    private static final String NOT_ISSUED_CODE = "A1086";
    private static final String EXPIRED_CODE = "A1087";
    private static final String MISMATCH_CODE = "A1088";

    /** {@code A1090} 인증코드 형식 부적합. 사용자가 잘못 입력한 것이라 불일치와 같이 다룬다. */
    private static final String CODE_MALFORMED_CODE = "A1090";

    /** 데모 계좌에 미리 넣어 두는 잔액. 구매 흐름을 끝까지 돌려 보려면 돈이 있어야 한다. */
    private static final String DEMO_BALANCE = "1000000";

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyyyMMdd");

    /** 적요 {@code GETIT 1219}에서 코드만 떼어낸다. */
    private static final Pattern AUTH_CODE = Pattern.compile("\\s*(\\d{4})\\s*$");

    private final SsafyFinanceClient client;
    private final String productUniqueNo;

    SsafyAccountAuthGateway(SsafyFinanceClient client, String productUniqueNo) {
        this.client = client;
        this.productUniqueNo = productUniqueNo;
    }

    /**
     * 계좌를 열고 데모 잔액을 넣는다.
     *
     * <p>입금이 실패해도 계좌번호는 돌려준다 — 잔액 0원인 계좌라도 정산을 받을 수는 있고,
     * 여기서 포기하면 이미 열린 계좌가 버려진다.
     */
    @Override
    public Optional<String> openDemoAccount(String userKey) {
        if (productUniqueNo == null || productUniqueNo.isBlank()) {
            log.warn("getit.ssafy.demand-deposit-product가 없어 데모 계좌를 열지 않는다.");
            return Optional.empty();
        }
        SsafyResponse created = client.callEdu(
                "createDemandDepositAccount", CREATE_ACCOUNT_PATH, userKey,
                SsafyFinanceClient.newInstitutionTxId(),
                Map.of("accountTypeUniqueNo", productUniqueNo));
        if (!created.isSucceeded()) {
            log.warn("SSAFY 데모 계좌 개설 실패. responseCode={}", created.responseCode());
            return Optional.empty();
        }
        String accountNo = created.recString("accountNo");
        if (accountNo == null) {
            log.warn("SSAFY 데모 계좌 개설 응답에 accountNo가 없다.");
            return Optional.empty();
        }
        SsafyResponse deposit = client.callEdu(
                "updateDemandDepositAccountDeposit", DEPOSIT_PATH, userKey,
                SsafyFinanceClient.newInstitutionTxId(),
                Map.of("accountNo", accountNo,
                        "transactionBalance", DEMO_BALANCE,
                        "transactionSummary", "데모 초기 잔액"));
        if (!deposit.isSucceeded()) {
            log.warn("데모 계좌 초기 입금 실패. 잔액 0원으로 둔다. responseCode={}", deposit.responseCode());
        }
        return Optional.of(accountNo);
    }

    /**
     * 거래내역에서 인증코드를 읽는다.
     *
     * <p>같은 계좌에 인증을 두 번 열었다면 <b>가장 최근 것</b>이 정답이다. 제공자가
     * 오름차순으로 주므로 뒤에서부터 찾는다.
     */
    @Override
    public Optional<String> findAuthCode(String userKey, String accountNo, String authText) {
        String today = LocalDate.now(com.getit.common.time.Kst.ZONE).format(DATE);
        SsafyResponse response = client.callEdu(
                "inquireTransactionHistoryList", HISTORY_PATH, userKey,
                SsafyFinanceClient.newInstitutionTxId(),
                Map.of("accountNo", accountNo, "startDate", today, "endDate", today,
                        "transactionType", "M", "orderByType", "DESC"));
        if (!response.isSucceeded()) {
            log.warn("거래내역 조회 실패. responseCode={}", response.responseCode());
            return Optional.empty();
        }
        Object list = response.rec().get("list");
        if (!(list instanceof List<?> rows)) {
            return Optional.empty();
        }
        for (int i = rows.size() - 1; i >= 0; i--) {
            if (!(rows.get(i) instanceof Map<?, ?> row)) {
                continue;
            }
            Object summary = row.get("transactionSummary");
            if (summary == null || !String.valueOf(summary).startsWith(authText)) {
                continue;
            }
            Matcher m = AUTH_CODE.matcher(String.valueOf(summary).substring(authText.length()));
            if (m.matches()) {
                return Optional.of(m.group(1));
            }
        }
        log.warn("거래내역에 '{}' 적요가 없다. 자동 인증을 포기한다.", authText);
        return Optional.empty();
    }

    /**
     * {@code POST /member} → {@code E4002}면 {@code POST /member/search}로 회수한다.
     *
     * <p><b>받는 값은 회원 이메일이 아니라 네임스페이스가 붙은 식별자다.</b> SSAFY 회원 ID는
     * 교육용 API 전체에서 전역 유일인데 조회는 우리 apiKey 범위만 본다 — 흔한 주소는 다른 팀이
     * 선점해 생성 {@code E4002}·조회 {@code E4003}로 둘 다 막힌다. 만드는 쪽은
     * {@code LinkedAccountTransactions.providerUserId}다.
     *
     * <p>이 조합이 멱등해서 마커가 없다 — 돈이 움직이지 않고 재시도해도 같은 값을 얻는다
     * (계약 문서 CAP-12). 재발급 API는 부르지 않는다. 기존 키를 무효화해 그 키를 쓰던
     * 판매자의 정산이 깨진다.
     */
    @Override
    public String ensureUserKey(String providerUserId) {
        SsafyResponse created = client.callMember("member", MEMBER_PATH, providerUserId);
        if (created.isSucceeded()) {
            return requireUserKey(created);
        }
        if (SsafyFinanceClient.ALREADY_EXISTS_CODE.equals(created.responseCode())) {
            SsafyResponse found = client.callMember("memberSearch", MEMBER_SEARCH_PATH, providerUserId);
            if (found.isSucceeded()) {
                return requireUserKey(found);
            }
            log.warn("SSAFY 사용자 키 회수 실패. responseCode={}", found.responseCode());
            throw ApiException.of(ErrorCode.PROVIDER_UNAVAILABLE);
        }
        log.warn("SSAFY 계정 생성 실패. responseCode={}", created.responseCode());
        throw ApiException.of(ErrorCode.PROVIDER_UNAVAILABLE);
    }

    /**
     * 예금주 조회. 돈이 움직이지 않아 마커가 없다.
     *
     * <p>{@code holder_name}·{@code bank_code}의 정본이 이 응답이다({@code AC-ACC-BANK-002}).
     * 제공자가 계좌를 거절하면 비어 있는 값을 돌려주고, 호출자가 422로 옮긴다. 통신 자체가
     * 실패한 경우는 <b>거절이 아니므로</b> 503을 던진다 — 빈 값으로 돌리면 사용자에게
     * "계좌가 잘못됐다"고 잘못 말하게 된다.
     */
    @Override
    public Optional<AccountHolder> lookupHolder(String userKey, String accountNo) {
        SsafyResponse response = client.callEdu(
                "inquireDemandDepositAccountHolderName", HOLDER_PATH, userKey,
                SsafyFinanceClient.newInstitutionTxId(), Map.of("accountNo", accountNo));

        if (response.outcome() == ProviderOutcome.UNKNOWN) {
            throw ApiException.of(ErrorCode.PROVIDER_UNAVAILABLE);
        }
        if (!response.isSucceeded()) {
            return Optional.empty();
        }
        String bankCode = response.recString("bankCode");
        String holderName = response.recString("userName");
        if (bankCode == null || holderName == null) {
            // 성공 응답인데 정본 필드가 없다. 사용자 입력을 그대로 저장하면 AC-ACC-BANK-002 위반이다.
            log.warn("SSAFY 예금주 조회 응답에 bankCode·userName이 없다.");
            throw ApiException.of(ErrorCode.PROVIDER_UNAVAILABLE);
        }
        return Optional.of(new AccountHolder(bankCode, holderName));
    }

    /**
     * 1원 송금. 호출자가 마커를 {@code STARTED}로 커밋한 뒤에만 부른다.
     *
     * <p>{@code institutionTxId}를 여기서 채번하지 않는다 — 마커가 커밋한 값을 그대로 쓴다.
     * 여기서 채번하면 재시도가 새 번호를 쓰게 되고 1원이 두 번 나간다.
     */
    @Override
    public ProviderOutcome openAuth(
            String userKey, String institutionTxId, String accountNo, String authText) {

        return client.callEdu("openAccountAuth", OPEN_AUTH_PATH, userKey, institutionTxId,
                Map.of("accountNo", accountNo, "authText", authText)).outcome();
    }

    /**
     * 인증코드 검증.
     *
     * <p><b>{@code H0000}만으로 성공을 판정하지 않는다.</b> 정상 응답에도 {@code REC.status}가
     * {@code SUCCESS}·{@code FAIL}로 갈린다. 둘을 함께 보고 판정한다.
     *
     * <p>실패 사유는 <b>원 송금의 도달 여부</b>를 말해 준다 — {@code A1086}은 미도달,
     * {@code A1087}·{@code A1088}은 도달이다. 그래서 재송금 없이 복구를 판별할 수 있다
     * (계약 문서 CAP-10).
     */
    @Override
    public CheckResult checkAuth(
            String userKey, String institutionTxId, String accountNo,
            String authText, String authCode) {

        SsafyResponse response = client.callEdu(
                "checkAuthCode", CHECK_AUTH_PATH, userKey, institutionTxId,
                Map.of("accountNo", accountNo, "authText", authText, "authCode", authCode));

        if (response.outcome() == ProviderOutcome.UNKNOWN) {
            return CheckResult.unknown();
        }
        if (response.isSucceeded()) {
            if ("FAIL".equals(response.recString("status"))) {
                // H0000 + FAIL. 코드가 틀렸다는 뜻이고 성공이 아니다.
                return CheckResult.failed(AuthFailure.MISMATCH);
            }
            return CheckResult.succeeded();
        }
        return switch (response.responseCode() == null ? "" : response.responseCode()) {
            case NOT_ISSUED_CODE -> CheckResult.failed(AuthFailure.NOT_ISSUED);
            case EXPIRED_CODE -> CheckResult.failed(AuthFailure.EXPIRED);
            case MISMATCH_CODE, CODE_MALFORMED_CODE -> CheckResult.failed(AuthFailure.MISMATCH);
            default -> {
                // 계좌번호·기업명 오류 같은 요청 자체의 결함이다. 사용자에게 "코드가 틀렸다"고
                // 말하면 거짓이 되므로 미확정으로 남겨 관리자 대사로 넘긴다.
                log.warn("SSAFY 인증코드 검증이 분류되지 않은 코드로 거절됐다. responseCode={}",
                        response.responseCode());
                yield CheckResult.unknown();
            }
        };
    }

    private static String requireUserKey(SsafyResponse response) {
        String userKey = response.recString("userKey");
        if (userKey == null) {
            log.warn("SSAFY 계정 응답에 userKey가 없다.");
            throw ApiException.of(ErrorCode.PROVIDER_UNAVAILABLE);
        }
        return userKey;
    }
}
