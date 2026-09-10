package com.getit.account;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * SMS 제공자가 붙기 전까지 쓰는 임시 발송기({@code S15P21B105-23}이 진짜 구현을 소유한다).
 *
 * <p><b>기본값은 본문을 남기지 않는다.</b> 인증코드는 응답·알림·로그 어디에도 넣지 않는다
 * (account-api.md §3). 그래서 수신 번호의 뒤 4자리와 본문 길이만 남긴다 — 발송이 시도됐는지는
 * 확인할 수 있고 코드는 새지 않는다.
 *
 * <p>실제 제공자는 {@link SolapiSmsSender}이며, 키가 설정된 환경에서만 만들어지고
 * {@code @Primary}로 이 빈을 이긴다({@link SolapiSmsSenderConfig}).
 * {@code @ConditionalOnMissingBean}만으로는 안 되는데, 그 조건은 자동설정 클래스에서만 평가
 * 순서가 보장되고 평범한 {@code @Configuration}에서는 두 빈이 함께 남을 수 있기 때문이다.
 *
 * <p>다만 대체 빈이 없으면 제공자가 없는 동안 아무도 로컬에서 인증을 눌러볼 수 없다. 그래서
 * {@code getit.sms.log-code=true}일 때만 본문을 그대로 로그에 찍는다.
 * <b>로컬 전용 스위치이며 배포 환경에서 켜지 않는다</b> — 켜면 인증코드가 로그로 새고,
 * 그 로그를 읽을 수 있는 사람은 누구의 번호든 인증할 수 있다.
 *
 * <p>{@link SmsSender#send}의 계약은 실패를 던지는 것이지만, 이 스텁은 예외로 던질 실패 자체가
 * 없다 — 제공자를 부르지 않고 그냥 로그만 남기고 끝난다. {@link SolapiSmsSender}가 붙기 전
 * 환경을 위한 자리표시자이므로 일부러 바꾸지 않는다.
 */
@Configuration
public class SmsSenderFallbackConfig {

    private static final Logger log = LoggerFactory.getLogger(SmsSenderFallbackConfig.class);

    /** 로컬에서 인증코드를 눈으로 보기 위한 스위치. 기본은 꺼져 있다. */
    @Value("${getit.sms.log-code:false}")
    private boolean logCode;

    @Bean
    @ConditionalOnMissingBean(SmsSender.class)
    public SmsSender loggingSmsSender() {
        return (phoneNumber, text) -> {
            String masked = phoneNumber.length() >= 4
                    ? phoneNumber.substring(phoneNumber.length() - 4)
                    : phoneNumber;
            if (logCode) {
                log.warn("SmsSender 미구현(S15P21B105-23). to=****{} body={}", masked, text);
                return;
            }
            log.warn("SmsSender가 아직 없어 발송을 버린다(S15P21B105-23). to=****{}, {}자",
                    masked, text.length());
        };
    }
}
