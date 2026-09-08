package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import com.getit.TestcontainersConfiguration;
import com.getit.common.time.Utc;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 알림 발행 계약. 정본은 {@code AP-NOTIFY-001~003}·{@code ACC-PHONE-004}와 SEQ-13이다.
 *
 * <p>요점 셋. <b>웹 알림은 호출자의 트랜잭션 안에 저장</b>되고, <b>SMS는 커밋 이후 1회</b>이며,
 * <b>SMS 실패가 거래 상태를 바꾸지 않는다.</b> 셋 다 커밋 경계를 사이에 두고 관찰해야 드러나므로
 * {@link TransactionTemplate}으로 경계를 직접 잡는다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = "getit.scheduling.enabled=false")
class NotificationPublishTest {

    private static final String DOMAIN = "@publish.test";
    private static final long VERIFIED = 6101L;
    private static final long UNVERIFIED = 6102L;
    private static final String PHONE = "01055556666";

    @Autowired
    private com.getit.contract.NotificationService notifications;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @MockitoBean
    private SmsSender smsSender;

    private TransactionTemplate tx;

    @BeforeEach
    @AfterEach
    void clean() {
        jdbcClient.sql("""
                DELETE FROM notification
                WHERE user_id IN (SELECT id FROM `user` WHERE email LIKE :domain)
                """).param("domain", "%" + DOMAIN).update();
        jdbcClient.sql("DELETE FROM `user` WHERE email LIKE :domain")
                .param("domain", "%" + DOMAIN).update();
    }

    @BeforeEach
    void setUp() {
        tx = new TransactionTemplate(transactionManager);
        insertUser(VERIFIED, "verified" + DOMAIN, PHONE);
        insertUser(UNVERIFIED, "unverified" + DOMAIN, null);
    }

    @Test
    @DisplayName("알림은 호출자 트랜잭션 안에 저장되고 SMS는 커밋 이후 1회다 (AC-AP-NOTIFY-001)")
    void savesInTransactionAndSendsSmsAfterCommit() {
        tx.executeWithoutResult(status -> {
            notifications.notify(VERIFIED, "PURCHASE_DONE", 9107L,
                    "결제가 완료되었습니다", "주문 상세에서 확인해 주세요.", "/trade/9107");
            // 커밋 전에는 한 통도 나가지 않는다 — 롤백되면 없던 일이어야 하기 때문이다.
            verifyNoInteractions(smsSender);
        });

        assertThat(notificationCountOf(VERIFIED)).isEqualTo(1);
        verify(smsSender, times(1)).send(eq(PHONE), anyString());
    }

    @Test
    @DisplayName("SMS에 로그인 사용자만 볼 수 있는 상세 화면 링크가 붙는다 (AP-NOTIFY-001)")
    void smsCarriesDetailLink() {
        tx.executeWithoutResult(status ->
                notifications.notify(VERIFIED, "PURCHASE_DONE", 9107L,
                        "결제가 완료되었습니다", "주문 상세에서 확인해 주세요.", "/trade/9107"));

        org.mockito.ArgumentCaptor<String> text = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(smsSender).send(eq(PHONE), text.capture());
        assertThat(text.getValue()).contains("http://localhost:5173/trade/9107");

        // 링크는 SMS에만 붙는다. 웹 알림 본문은 그대로다.
        assertThat(bodyOf(VERIFIED)).isEqualTo("주문 상세에서 확인해 주세요.");
    }

    @Test
    @DisplayName("경로가 없으면 링크 없이 보낸다 — 빈 URL을 만들지 않는다")
    void nullPathSendsNoLink() {
        tx.executeWithoutResult(status ->
                notifications.notify(VERIFIED, "AUTO_PURCHASE_PAYMENT_FAILED", null,
                        "자동구매 결제가 실패했습니다", "다시 등록할 수 있습니다.", null));

        org.mockito.ArgumentCaptor<String> text = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(smsSender).send(eq(PHONE), text.capture());
        assertThat(text.getValue()).doesNotContain("http").doesNotContain("null");
    }

    @Test
    @DisplayName("롤백된 트랜잭션은 알림 0건이고 SMS 0회다 (AC-AP-NOTIFY-001)")
    void rollbackLeavesNothing() {
        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
            notifications.notify(VERIFIED, "PURCHASE_DONE", 9107L, "제목", "본문", "/trade/9107");
            throw new IllegalStateException("결과 트랜잭션이 터졌다");
        })).isInstanceOf(IllegalStateException.class);

        assertThat(notificationCountOf(VERIFIED)).isZero();
        verifyNoInteractions(smsSender);
    }

    @Test
    @DisplayName("SMS 발송이 실패해도 롤백하지 않고 알림 행이 남는다 (AC-AP-NOTIFY-002)")
    void smsFailureDoesNotRollBack() {
        doThrow(new RuntimeException("provider down")).when(smsSender).send(any(), any());

        tx.executeWithoutResult(status ->
                notifications.notify(VERIFIED, "PURCHASE_DONE", 9107L, "제목", "본문", "/trade/9107"));

        assertThat(notificationCountOf(VERIFIED)).isEqualTo(1);
        verify(smsSender, times(1)).send(eq(PHONE), anyString());
    }

    @Test
    @DisplayName("인증된 번호가 없으면 웹 알림만 저장하고 SMS는 0회다 (AC-ACC-PHONE-004)")
    void unverifiedNumberGetsWebNotificationOnly() {
        tx.executeWithoutResult(status -> {
            notifications.notify(VERIFIED, "AGENT_MATCHED", 9107L, "체결", "본문", "/trade/9107");
            notifications.notify(UNVERIFIED, "AGENT_MATCHED", 9107L, "체결", "본문", "/trade/9107");
        });

        assertThat(notificationCountOf(VERIFIED)).isEqualTo(1);
        assertThat(notificationCountOf(UNVERIFIED)).isEqualTo(1);
        verify(smsSender, times(1)).send(eq(PHONE), anyString());
        verify(smsSender, times(1)).send(any(), any());
    }

    // ---- 도우미 ---------------------------------------------------------

    /** {@code phone}이 null이면 인증된 번호가 없는 회원이다. */
    private void insertUser(long id, String email, String phone) {
        jdbcClient.sql("""
                INSERT INTO `user` (id, email, password_hash, nickname, phone_number,
                                    phone_verified_at, created_at, updated_at)
                VALUES (:id, :email, '$2a$10$notusedinthistest', :nickname, :phone,
                        :verifiedAt, NOW(6), NOW(6))
                """)
                .param("id", id).param("email", email).param("nickname", "수신자" + id)
                .param("phone", phone)
                .param("verifiedAt", phone == null ? null : Utc.toDb(java.time.Instant.now()))
                .update();
    }

    private String bodyOf(long userId) {
        return jdbcClient.sql("SELECT body FROM notification WHERE user_id = :id")
                .param("id", userId).query(String.class).single();
    }

    private long notificationCountOf(long userId) {
        return jdbcClient.sql("SELECT COUNT(*) FROM notification WHERE user_id = :id")
                .param("id", userId).query(Long.class).single();
    }
}
