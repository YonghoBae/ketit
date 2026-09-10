package com.getit.account;

import com.getit.account.dto.PhoneVerificationRequest;
import com.getit.account.dto.PhoneVerificationResponse;
import com.getit.account.dto.PhoneVerifiedResponse;
import com.getit.account.dto.VerifyPhoneRequest;
import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.security.CurrentUserProvider;
import com.getit.common.time.Kst;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 휴대전화 인증. 계약의 정본은 docs/api/account-api.md §3이고 규범 문장은
 * {@code ACC-PHONE-001~003}이다.
 *
 * <h2>커밋 경계가 두 곳에서 특이하다</h2>
 * <ol>
 *   <li><b>발송은 커밋 이후, 트랜잭션 밖에서 1회다</b>({@code ACC-PHONE-001}). 행을 먼저
 *       커밋하고 SMS를 보낸다. 발송이 실패해도 인증 요청은 살아 있고 회원은 재요청한다.</li>
 *   <li><b>실패한 시도는 커밋되어야 한다</b>({@code ACC-PHONE-002}). 실패 응답은 예외로 나가고
 *       예외는 트랜잭션을 되돌리므로, 검증 경로는 트랜잭션 안에 있으면 안 된다. 그래서
 *       {@link #verify}에는 {@code @Transactional}이 없고, 시도 횟수 증가는 저장소의 단일
 *       문장이 자기 트랜잭션에서 커밋하며, 성공 커밋만 {@link TransactionTemplate}으로 묶는다.</li>
 * </ol>
 */
@Service
public class PhoneVerificationService {

    private static final Logger log = LoggerFactory.getLogger(PhoneVerificationService.class);

    /** 5회 실패한 코드는 폐기된다 — 정답을 넣어도 통과하지 않는다({@code ACC-PHONE-002}). */
    public static final int MAX_ATTEMPTS = 5;

    private static final Duration CODE_TTL = Duration.ofMinutes(3);

    /**
     * 발송 요청의 창과 그 안에서 허용하는 횟수(account-api.md §3의 {@code RATE_LIMITED}).
     *
     * <p>3분 창에 3건이면 코드 만료(3분)마다 재요청하는 정상 사용은 막지 않고, 루프로 SMS
     * 비용을 태우는 것은 막는다. 재발송이 이전 코드를 폐기하므로 무제한이면 남의 계정을
     * 인증 불가 상태로 묶어 둘 수도 있다.
     */
    private static final Duration REQUEST_WINDOW = Duration.ofMinutes(3);

    private static final int MAX_REQUESTS_PER_WINDOW = 3;
    private static final int CODE_LENGTH = 6;
    private static final Pattern CODE_FORMAT = Pattern.compile("\\d{6}");
    private static final String SMS_TEXT = "[GETIT] 인증번호 %s를 입력해 주세요. 3분 안에 유효합니다.";

    private final PhoneVerificationRepository verificationRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final CurrentUserProvider currentUserProvider;
    private final SmsSender smsSender;
    private final TransactionTemplate transactionTemplate;
    private final SecureRandom random = new SecureRandom();

    public PhoneVerificationService(
            PhoneVerificationRepository verificationRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            CurrentUserProvider currentUserProvider,
            SmsSender smsSender,
            PlatformTransactionManager transactionManager) {
        this.verificationRepository = verificationRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.currentUserProvider = currentUserProvider;
        this.smsSender = smsSender;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    /**
     * 코드 발급. 같은 사용자의 이전 미검증 요청은 이 요청으로 즉시 폐기된다 —
     * <b>유효한 코드는 항상 최대 1개다</b>(account-api.md §3).
     *
     * <p>{@code user.phone_number}와 {@code phone_verified_at}은 이 시점에 바뀌지 않는다.
     * 본인이 이미 인증한 번호를 다시 제출하는 것도 허용하며, 그때도 기존 인증은 그대로다.
     */
    @Transactional
    public PhoneVerificationResponse request(PhoneVerificationRequest request) {
        Long userId = currentUserProvider.requireUserId();
        String phoneNumber = request.phoneNumber();
        requireNotTakenByOthers(phoneNumber, userId);

        Instant now = Kst.now();
        if (verificationRepository.countByUserIdAndCreatedAtAfter(userId, now.minus(REQUEST_WINDOW))
                >= MAX_REQUESTS_PER_WINDOW) {
            throw PhoneErrors.tooManyRequests(REQUEST_WINDOW);
        }
        List<PhoneVerification> previous =
                verificationRepository.findByUserIdAndConsumedAtIsNull(userId);
        previous.forEach(verification -> verification.consume(now));

        String code = generateCode();
        PhoneVerification issued = verificationRepository.save(PhoneVerification.issue(
                userId, phoneNumber, passwordEncoder.encode(code), now.plus(CODE_TTL)));

        sendAfterCommit(phoneNumber, code);
        return PhoneVerificationResponse.of(issued);
    }

    /**
     * 코드 검증. 성공하면 같은 트랜잭션에서 요청을 소진하고 회원의 번호·인증 시각을 기록한다.
     *
     * <p>{@code @Transactional}이 없는 것은 의도다 — 위 클래스 주석의 두 번째 항목을 보라.
     */
    public PhoneVerifiedResponse verify(Long verificationId, VerifyPhoneRequest request) {
        Long userId = currentUserProvider.requireUserId();
        PhoneVerification verification = verificationRepository.findById(verificationId)
                .orElseThrow(PhoneErrors::verificationNotFound);
        // 타인 소유는 존재를 은닉하는 404가 아니라 403이다(escrow §1.2 (c)).
        //
        // CurrentUserProvider.requireOwner를 쓰지 않는다 — 그 메서드는 ADMIN을 통과시키는데,
        // 그러면 관리자가 남의 번호를 인증해 줄 수 있다. §3의 액터는 "USER(본인)"뿐이고
        // 관리자용 경로는 존재하지 않는다. 읽기 리소스의 관리자 열람과는 다른 문제다.
        if (!verification.getUserId().equals(userId)) {
            throw ApiException.of(ErrorCode.FORBIDDEN);
        }

        if (verification.isConsumed() || verification.remainingAttempts() <= 0) {
            throw PhoneErrors.codeDiscarded();
        }
        if (verification.isExpired(Kst.now())) {
            throw PhoneErrors.codeExpired();
        }
        if (!CODE_FORMAT.matcher(request.code()).matches()) {
            recordFailure(verification);
            throw PhoneErrors.codeMalformed();
        }
        if (!passwordEncoder.matches(request.code(), verification.codeHash())) {
            recordFailure(verification);
            throw PhoneErrors.codeMismatch();
        }
        return complete(verification, userId);
    }

    /** 성공 커밋. 요청 소진과 회원 갱신이 한 트랜잭션이어야 한다({@code ACC-PHONE-001}). */
    private PhoneVerifiedResponse complete(PhoneVerification verification, Long userId) {
        return transactionTemplate.execute(status -> {
            // 트랜잭션 안에서 다시 읽는다. 검증하는 사이 다른 요청이 이 행을 폐기했을 수 있다.
            PhoneVerification fresh = verificationRepository
                    .findByIdAndUserId(verification.getId(), userId)
                    .orElseThrow(PhoneErrors::verificationNotFound);
            if (fresh.isConsumed()) {
                throw PhoneErrors.codeDiscarded();
            }
            // 검증 성공 직전에 다른 계정이 같은 번호를 선점했으면 인증 시각을 쓰지 않는다.
            requireNotTakenByOthers(fresh.getPhoneNumber(), userId);

            User user = userRepository.findById(userId)
                    .orElseThrow(() -> ApiException.of(ErrorCode.UNAUTHENTICATED));
            Instant now = Kst.now();
            fresh.consume(now);
            user.verifyPhone(fresh.getPhoneNumber(), now);
            return PhoneVerifiedResponse.of(user);
        });
    }

    /**
     * 실패 1회 기록. 저장소의 단일 문장이 자기 트랜잭션에서 커밋하므로, 이 뒤에 예외를 던져도
     * 시도 횟수는 남는다. 상한에 닿으면 같은 문장이 폐기까지 처리한다.
     */
    private void recordFailure(PhoneVerification verification) {
        verificationRepository.recordFailedAttempt(verification.getId(), MAX_ATTEMPTS, Kst.now());
    }

    private void requireNotTakenByOthers(String phoneNumber, Long userId) {
        if (userRepository.existsByPhoneNumberAndPhoneVerifiedAtIsNotNullAndIdNot(
                phoneNumber, userId)) {
            throw PhoneErrors.phoneNumberTaken();
        }
    }

    /** 6자리 숫자. 앞자리 0도 나온다 — 문자열이므로 잃지 않는다. */
    private String generateCode() {
        StringBuilder code = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            code.append(random.nextInt(10));
        }
        return code.toString();
    }

    /**
     * 커밋 이후에 SMS를 1회 보낸다. 트랜잭션이 없으면(단위 테스트 등) 곧바로 보낸다.
     *
     * <p>발송 실패는 이 엔드포인트의 오류가 아니다 — 행은 이미 커밋됐고 회원은 재요청할 수 있다.
     * {@link SmsSender#send}는 이제 실패를 {@link RuntimeException}으로 던지므로 여기서 삼킨다.
     */
    private void sendAfterCommit(String phoneNumber, String code) {
        String text = SMS_TEXT.formatted(code);
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            send(phoneNumber, text);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                send(phoneNumber, text);
            }
        });
    }

    /** 실패를 여기서 삼킨다 — 본문(인증코드)은 로그에 남기지 않는다. */
    private void send(String phoneNumber, String text) {
        try {
            smsSender.send(phoneNumber, text);
        } catch (RuntimeException e) {
            log.warn("인증 SMS 발송 실패. 인증 요청은 그대로 유효하다: {}", e.toString());
        }
    }
}
