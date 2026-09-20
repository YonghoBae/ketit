package com.getit.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.getit.TestcontainersConfiguration;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

/**
 * 키가 설정된 환경에서 컨텍스트가 실제로 뜨고 솔라피 발송기가 이기는지 확인한다.
 *
 * <p><b>이 테스트가 없어서 한 번 깨졌다.</b> {@link SolapiSmsSenderTest}는 발송기를 직접
 * {@code new}로 만들어 검증하므로 빈 조립 문제를 못 잡는다. 키를 처음 넣고 띄웠을 때
 * {@code RestClient.Builder} 빈이 없어 기동이 죽었고, 그 경로를 여기서 막는다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = {
        "getit.scheduling.enabled=false",
        "getit.sms.solapi.api-key=NCSTEST0000000000",
        "getit.sms.solapi.api-secret=SECRET00000000000000000000000000",
        "getit.sms.solapi.sender=01000000000"
})
class SolapiSmsSenderContextTest {

    @Autowired
    private SmsSender smsSender;

    @Test
    @DisplayName("키가 있으면 솔라피 발송기가 주입된다 — 대체 발송기가 아니다")
    void solapiSenderWinsWhenConfigured() {
        assertThat(smsSender).isInstanceOf(SolapiSmsSender.class);
    }
}
