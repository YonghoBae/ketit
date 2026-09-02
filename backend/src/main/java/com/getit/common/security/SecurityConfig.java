package com.getit.common.security;

import com.getit.common.idempotency.IdempotencyInterceptor;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import tools.jackson.databind.ObjectMapper;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * 인증·인가 구성. 정본은 docs/api/trade-api.md §1.1이다.
 *
 * <ul>
 *   <li>모든 엔드포인트가 {@code Authorization: Bearer <access-token>}을 요구한다.</li>
 *   <li>예외는 토큰을 발급받기 전에 부르는 세 경로뿐이다 — 가입·로그인·재발급.</li>
 *   <li>{@code /api/admin/**}는 {@code ADMIN}만 접근한다. {@code USER}의 호출은 403이다.</li>
 *   <li>세션을 만들지 않는다. 상태는 토큰에만 있다.</li>
 * </ul>
 */
@Configuration
@EnableConfigurationProperties({JwtProperties.class, CorsProperties.class})
public class SecurityConfig {

    /** 토큰 없이 부를 수 있는 경로. account-api.md §2가 정본이다. */
    private static final String[] PUBLIC_POST = {
            "/api/auth/signup",
            "/api/auth/login",
            "/api/auth/refresh"
    };

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            JwtTokenService tokenService,
            ObjectMapper objectMapper,
            CorsConfigurationSource corsConfigurationSource) throws Exception {

        return http
                // 토큰을 헤더로 싣고 세션·쿠키를 쓰지 않으므로 CSRF 대상이 없다.
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, PUBLIC_POST).permitAll()
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        .requestMatchers("/api/admin/**").hasRole(Role.ADMIN.name())
                        .anyRequest().authenticated())
                .exceptionHandling(handling -> handling
                        .authenticationEntryPoint(new RestAuthenticationEntryPoint(objectMapper))
                        .accessDeniedHandler(new RestAccessDeniedHandler(objectMapper)))
                .addFilterBefore(
                        new JwtAuthenticationFilter(tokenService),
                        UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    /**
     * 프론트엔드 오리진 허용. 오리진 목록은 {@link CorsProperties}가 설정에서 읽는다.
     *
     * <p>{@code allowCredentials}를 켜지 않는다 — 인증은 쿠키가 아니라 {@code Authorization}
     * 헤더로만 이뤄지므로(trade-api.md §1.1) 자격증명 동반 요청을 허용할 이유가 없다.
     */
    @Bean
    public CorsConfigurationSource corsConfigurationSource(CorsProperties properties) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(properties.allowedOrigins());
        configuration.setAllowedMethods(List.of("GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of(
                HttpHeaders.AUTHORIZATION,
                HttpHeaders.CONTENT_TYPE,
                IdempotencyInterceptor.HEADER));
        // 생성 응답의 Location을 브라우저 JS가 읽을 수 있어야 한다.
        configuration.setExposedHeaders(List.of(HttpHeaders.LOCATION));
        configuration.setMaxAge(Duration.ofHours(1));

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", configuration);
        return source;
    }

    /**
     * 비밀번호 해시. {@code user.password_hash}는 솔트를 포함한 단방향 해시이며
     * 원문과 해시 모두 어떤 응답에도 나가지 않는다(ERD §3.1, {@code ACC-AUTH-002}).
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
