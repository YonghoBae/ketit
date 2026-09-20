package com.getit.common.security;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 프론트엔드 오리진 허용 목록.
 *
 * <p>와일드카드({@code *})를 쓰지 않는다. 인증이 {@code Authorization} 헤더로 이뤄지므로
 * 오리진을 열어 두면 아무 사이트나 브라우저에 남은 토큰으로 API를 부를 수 있다.
 * 배포 도메인이 생기면 환경 변수 {@code GETIT_CORS_ALLOWED_ORIGINS}에 추가한다.
 *
 * @param allowedOrigins 허용할 오리진. 기본값은 로컬 개발 서버다
 */
@ConfigurationProperties(prefix = "getit.cors")
public record CorsProperties(List<String> allowedOrigins) {

    public CorsProperties {
        if (allowedOrigins == null || allowedOrigins.isEmpty()) {
            allowedOrigins = List.of("http://localhost:5173", "http://127.0.0.1:5173");
        }
    }
}
