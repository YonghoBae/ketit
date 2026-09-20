package com.getit.notify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.getit.TestcontainersConfiguration;
import nl.martijndwars.webpush.PushService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/**
 * {@code subject}가 빈 문자열인 환경에서 {@code PushService} 빈이 실제로 등록되지 않는지 확인한다.
 *
 * <p><b>이 테스트가 없어서 두 번 갈렸다.</b> {@code @ConditionalOnProperty}는 "값이 있는지"가 아니라
 * "프로퍼티가 존재하는지"만 본다 — 빈 문자열도 존재로 친다. {@code public-key}·{@code private-key}만
 * 조건에 걸었을 때 {@code subject}를 빈 문자열로 두면 빈은 살아 있는데
 * {@code WebPushProperties.isConfigured()}는 false였다({@code subject}를 조건에 추가한 뒤에도
 * "빈 문자열은 존재"라는 같은 함정이 {@code subject} 자체에 남아 있었다). 지금은
 * {@link WebPushProperties.Configured}가 {@link WebPushProperties#isConfigured()}를 그대로
 * 호출하므로 이 정의는 하나뿐이고, 이 테스트가 그 사실을 고정한다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = {
        "getit.scheduling.enabled=false",
        "getit.push.vapid.public-key=BCE1z9Oi3ZtD-iVeyClm5Inib0p0JyMS3j-8x6zf6-7tB8LGtwkdrgBShUw22_N0eFQwrVJTb40Jx7RqeuUHDGo",
        "getit.push.vapid.private-key=0_VWi7SefKJPtV9Vl5FzQCGgKL9Gx9u0QBl1F5GUES4",
        "getit.push.vapid.subject="
})
class WebPushConfigConditionTest {

    @Autowired
    private ApplicationContext applicationContext;

    @Autowired
    private MockMvc mockMvc;

    @Test
    @DisplayName("subject가 빈 문자열이면 PushService 빈이 등록되지 않는다")
    void pushServiceAbsentWithBlankSubject() {
        assertThat(applicationContext.getBeanNamesForType(PushService.class)).isEmpty();
    }

    @Test
    @DisplayName("subject가 빈 문자열이면 웹 푸시 채널도 등록되지 않는다")
    void webPushChannelAbsentWithBlankSubject() {
        assertThat(applicationContext.getBeanNamesForType(WebPushChannel.class)).isEmpty();
    }

    @Test
    @DisplayName("subject가 빈 문자열이면 공개키 조회는 미설정으로 본다")
    void publicKeyReportsUnconfiguredWithBlankSubject() throws Exception {
        mockMvc.perform(get("/api/push/vapid-public-key"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicKey").value(""));
    }
}
