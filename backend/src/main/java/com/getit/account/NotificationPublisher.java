package com.getit.account;

import com.getit.common.security.CorsProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 알림 발행. 계약의 정본은 {@link com.getit.contract.NotificationService}이고 규범 문장은
 * {@code AP-NOTIFY-001~003}·{@code ACC-PHONE-004}, 경계는 SEQ-13이다.
 *
 * <p><b>웹 알림은 호출자의 트랜잭션 안에 저장하고 SMS는 그 커밋 이후에 보낸다.</b> 호출자는
 * 자기 트랜잭션 안에서 부르기만 하면 되고 경계를 알 필요가 없다.
 *
 * <p>이 클래스는 <b>호출자의 트랜잭션을 절대 깨뜨리지 않는다.</b> 승인 결과 확정 트랜잭션이
 * 알림 저장을 같은 트랜잭션에서 하므로(SEQ-04), 여기서 예외가 나가면 이미 카드에 청구된 돈에
 * 대응하는 주문·매물·에이전트 전이가 통째로 롤백된다. 그래서 본문은 컬럼 길이로 자르고
 * SMS 실패는 삼킨다({@code AP-NOTIFY-002}).
 */
@Service
public class NotificationPublisher implements com.getit.contract.NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationPublisher.class);

    /** ERD §3.14의 컬럼 길이. 넘치면 저장이 실패하고 호출자 트랜잭션이 함께 죽는다. */
    private static final int TITLE_MAX = 120;
    private static final int BODY_MAX = 500;

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final SmsSender smsSender;
    private final CorsProperties corsProperties;

    public NotificationPublisher(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            SmsSender smsSender,
            CorsProperties corsProperties) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.smsSender = smsSender;
        this.corsProperties = corsProperties;
    }

    /**
     * {@inheritDoc}
     *
     * <p>{@code @Transactional}을 붙이지 않는다. 호출자의 트랜잭션에 그대로 얹혀야
     * 롤백이 알림까지 되돌린다({@code AP-NOTIFY-001}).
     */
    @Override
    public void notify(Long userId, String type, Long refId, String title, String body,
            String path) {
        notificationRepository.save(Notification.create(
                userId, type, refId, clip(title, TITLE_MAX), clip(body, BODY_MAX)));

        // 번호는 트랜잭션 안에서 읽어 둔다. afterCommit에는 영속성 컨텍스트가 없다.
        String phoneNumber = userRepository.findById(userId)
                .filter(user -> user.getPhoneVerifiedAt() != null)
                .map(User::getPhoneNumber)
                .orElse(null);
        if (phoneNumber == null) {
            // 인증된 번호가 없으면 웹 알림만 남기고 발송 API를 부르지 않는다(ACC-PHONE-004).
            return;
        }
        sendAfterCommit(phoneNumber, smsText(title, body, path));
    }

    /**
     * SMS 본문. 경로가 있으면 오리진을 붙여 링크 한 줄을 더한다({@code AP-NOTIFY-001}).
     *
     * <p><b>링크는 SMS에만 붙는다.</b> 웹 알림 본문은 호출자가 준 그대로 저장한다 — 알림함에서는
     * 그 화면으로 가는 다른 수단이 이미 있다.
     *
     * <p>오리진은 새 프로퍼티를 만들지 않고 {@code getit.cors.allowed-origins}의 첫 항목을
     * 쓴다. 그게 프론트엔드 오리진이고, 두 곳에 적으면 배포 도메인이 생길 때 한쪽만 바뀐다.
     */
    private String smsText(String title, String body, String path) {
        String text = title + "\n" + body;
        if (path == null || path.isBlank()) {
            return text;
        }
        return text + "\n" + corsProperties.allowedOrigins().get(0) + path;
    }

    /** 커밋 이후 1회. 트랜잭션이 없으면(단위 테스트 등) 곧바로 보낸다. */
    private void sendAfterCommit(String phoneNumber, String text) {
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

    /**
     * SMS는 보조 채널이다. 실패를 삼키지 않으면 {@code afterCommit}의 예외가 커밋을 호출한
     * 쪽으로 전파되어, 이미 확정된 거래가 500으로 나간다({@code AP-NOTIFY-002}).
     */
    private void send(String phoneNumber, String text) {
        try {
            smsSender.send(phoneNumber, text);
        } catch (RuntimeException e) {
            log.warn("알림 SMS 발송 실패. 웹 알림함에 같은 내용이 남아 있다: {}", e.toString());
        }
    }

    private static String clip(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
