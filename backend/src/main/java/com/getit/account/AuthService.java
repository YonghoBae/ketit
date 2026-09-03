package com.getit.account;

import com.getit.account.dto.LoginRequest;
import com.getit.account.dto.LogoutResponse;
import com.getit.account.dto.MyProfileResponse;
import com.getit.account.dto.RefreshTokenRequest;
import com.getit.account.dto.SignupRequest;
import com.getit.account.dto.TokenResponse;
import com.getit.common.security.JwtProperties;
import com.getit.common.security.JwtTokenService;
import com.getit.common.security.Role;
import com.getit.common.time.Kst;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 회원가입과 세션. 계약의 정본은 docs/api/account-api.md §2이고 규범 문장은
 * {@code ACC-AUTH-001~007}이다.
 *
 * <p>이 클래스가 만드는 상태는 두 가지뿐이다 — {@code user} 1건(가입)과 {@code user_session}
 * 1건(로그인·갱신). 토큰의 발급·해석은 {@link JwtTokenService}가 이미 하며 여기서는
 * <b>저장과 폐기</b>만 한다.
 *
 * <p>외부 호출이 없어 {@code Idempotency-Key}도 {@code financial_operation} 마커도 없다.
 */
@Service
public class AuthService {

    private final UserRepository userRepository;
    private final UserSessionRepository sessionRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService tokenService;
    private final JwtProperties jwtProperties;

    /**
     * 존재하지 않는 이메일로 로그인했을 때 비교할 더미 해시.
     *
     * <p>계정이 없을 때 해시 비교를 건너뛰면 응답 시간 차이로 계정 존재를 알아낼 수 있다. 그래서
     * 같은 비용의 비교를 한 번 수행한 뒤 같은 401을 낸다({@code ACC-AUTH-003}).
     *
     * <p><b>상수로 박아 두지 않고 기동 시 만든다.</b> 손으로 적은 해시는 형식이 틀려도 조용히
     * {@code false}만 반환해서(BCrypt는 잘못된 해시에 경고 로그를 남기고 실패한다) 비교 비용이
     * 사라진 것을 아무도 알아채지 못한다. 실제 인코더로 만들면 비용 설정까지 같아진다.
     * 원문은 어디에도 남지 않는다.
     */
    private final String dummyHash;

    public AuthService(
            UserRepository userRepository,
            UserSessionRepository sessionRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService tokenService,
            JwtProperties jwtProperties) {
        this.userRepository = userRepository;
        this.sessionRepository = sessionRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenService = tokenService;
        this.jwtProperties = jwtProperties;
        this.dummyHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    /**
     * 가입. 이메일·닉네임이 이미 쓰이고 있으면 409이고 {@code user}를 만들지 않는다
     * ({@code ACC-AUTH-001}).
     *
     * <p>액세스 토큰을 여기서 발급하지 않는다 — 가입 직후 클라이언트가
     * {@code POST /api/auth/login}을 부른다. 토큰 발급 경로를 하나로 두어 만료 계산과 실패
     * 처리를 한 곳에 모은다(account-api.md §2 signup).
     */
    @Transactional
    public MyProfileResponse signUp(SignupRequest request) {
        if (userRepository.existsByEmail(request.email())) {
            throw AuthErrors.emailDuplicate();
        }
        if (userRepository.existsByNickname(request.nickname())) {
            throw AuthErrors.nicknameDuplicate();
        }
        User user = User.signUp(
                request.email(), passwordEncoder.encode(request.password()), request.nickname());
        try {
            // 위 두 검사와 INSERT 사이에 다른 요청이 같은 값을 넣을 수 있다. 유니크 제약이
            // 최종 판정자이므로 위반을 409로 되돌린다 — 500으로 나가면 계약이 아니다.
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            // 어느 제약이 깨졌는지는 예외에서 읽는다. 플러시가 실패한 영속성 컨텍스트로
            // 다시 조회하면 동작이 규정되지 않았고(JPA 3.2 §3.2.4), 그 조회마저 터지면
            // 계약상 409여야 하는 응답이 500으로 나간다.
            throw isNicknameConflict(e)
                    ? AuthErrors.nicknameDuplicate()
                    : AuthErrors.emailDuplicate();
        }
        return MyProfileResponse.ofNewUser(user);
    }

    /**
     * 로그인. 액세스 토큰과 리프레시 토큰을 각각 1개 발급하고 세션 1건을 커밋한다.
     *
     * <p>같은 자격증명으로 두 번 로그인하면 세션 두 건이 각자의 만료까지 함께 유효하다 —
     * 다중 기기 로그인은 허용이며 세션 목록 조회 경로는 만들지 않는다({@code ACC-AUTH-006}).
     */
    @Transactional
    public TokenResponse login(LoginRequest request) {
        Optional<User> found = userRepository.findByEmail(request.email());
        if (found.isEmpty()) {
            passwordEncoder.matches(request.password(), dummyHash);
            throw AuthErrors.authenticationFailed();
        }
        User user = found.get();
        if (!passwordEncoder.matches(request.password(), user.passwordHash())) {
            throw AuthErrors.authenticationFailed();
        }
        return issue(user.getId(), user.getRole());
    }

    /**
     * 갱신(회전). 제출된 세션을 폐기하고 <b>같은 트랜잭션에서</b> 새 세션을 만든다
     * ({@code ACC-AUTH-006}).
     *
     * <p>없는 토큰은 404, 만료·이미 폐기(재사용)는 409이며 어느 쪽도 새 토큰을 발급하지 않는다.
     * 재사용을 탐지해 그 사용자의 다른 세션까지 연쇄 폐기하지는 않는다 — 범위 밖이다.
     */
    @Transactional
    public TokenResponse refresh(RefreshTokenRequest request) {
        UserSession session = sessionRepository.findByRefreshTokenHash(hash(request.refreshToken()))
                .orElseThrow(AuthErrors::refreshTokenNotFound);
        if (session.isRevoked()) {
            throw AuthErrors.refreshTokenRevoked();
        }
        Instant now = Kst.now();
        if (session.isExpired(now)) {
            throw AuthErrors.refreshTokenExpired();
        }
        // 세션은 남았지만 회원이 없는 상태(수동 삭제 등)를 500으로 흘리지 않는다.
        User user = userRepository.findById(session.getUserId())
                .orElseThrow(AuthErrors::refreshTokenNotFound);

        // 폐기에 성공한 요청만 새 토큰을 받는다. 같은 토큰으로 동시에 들어온 두 요청 중
        // 하나는 여기서 0을 받고 409로 돌아간다 — 위의 isRevoked() 검사만으로는 그 창이 열린다.
        if (sessionRepository.revokeIfLive(session.getId(), now) == 0) {
            throw AuthErrors.refreshTokenRevoked();
        }
        return issue(user.getId(), user.getRole());
    }

    /**
     * 로그아웃. 폐기할 세션이 없거나 이미 폐기·만료됐어도 200이고 상태 변경이 없다
     * ({@code ACC-AUTH-007} 자연 멱등).
     *
     * <p>이미 발급된 액세스 토큰은 무효화되지 않는다 — 자기 만료까지 그대로 유효하다
     * ({@code ACC-AUTH-005}). 그 토큰을 즉시 끊는 경로는 설계상 존재하지 않는다.
     */
    @Transactional
    public LogoutResponse logout(RefreshTokenRequest request) {
        // 같은 조건부 UPDATE를 쓴다. 이미 폐기된 세션이면 갱신 행이 0이고 그대로 200이다.
        sessionRepository.findByRefreshTokenHash(hash(request.refreshToken()))
                .ifPresent(session -> sessionRepository.revokeIfLive(session.getId(), Kst.now()));
        return LogoutResponse.done();
    }

    /** 토큰 두 개를 발급하고 세션 1건을 남긴다. 로그인과 갱신이 같은 경로를 쓴다. */
    private TokenResponse issue(Long userId, Role role) {
        String accessToken = tokenService.issueAccessToken(userId, role);
        String refreshToken = tokenService.issueRefreshToken(userId, role);
        // 만료는 토큰 안의 exp와 같은 값이어야 한다. 발급 호출이 자기 시각을 쓰므로 여기서
        // 다시 읽은 now와 밀리초 미만의 차이가 날 수 있고, 그 차이는 계약에 영향을 주지 않는다.
        Instant now = Kst.now();
        Instant refreshExpiresAt = now.plus(jwtProperties.refreshTokenTtl());

        sessionRepository.save(UserSession.issue(userId, hash(refreshToken), refreshExpiresAt));

        return new TokenResponse(
                accessToken,
                TokenResponse.BEARER,
                Kst.at(now.plus(jwtProperties.accessTokenTtl())),
                refreshToken,
                Kst.at(refreshExpiresAt),
                userId,
                role);
    }

    /**
     * 깨진 제약이 닉네임 쪽인지. 아니면 이메일 쪽으로 본다.
     *
     * <p>제약 이름({@code ux_user_nickname})으로 판정한다. 유니크 제약이 이메일·닉네임 둘뿐이라
     * 이 판정으로 충분하고, 이름이 바뀌면 중복 가입 테스트가 먼저 깨진다.
     */
    private static boolean isNicknameConflict(DataIntegrityViolationException e) {
        String message = e.getMostSpecificCause().getMessage();
        return message != null && message.contains("ux_user_nickname");
    }

    /**
     * 리프레시 토큰의 저장·조회용 해시.
     *
     * <p>BCrypt를 쓰지 않는다 — 솔트가 매번 달라 {@code ux_user_session_token}으로 조회할 수
     * 없다. 토큰은 서버가 만든 고엔트로피 값이라 사전 공격 대상이 아니므로 고정 SHA-256으로
     * 충분하다. 원문은 어디에도 저장하지 않는다({@code ACC-AUTH-006}).
     */
    private static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256을 사용할 수 없습니다.", e);
        }
    }
}
