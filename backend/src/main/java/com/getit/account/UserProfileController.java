package com.getit.account;

import com.getit.account.dto.MyProfileResponse;
import com.getit.account.dto.PublicProfileResponse;
import com.getit.account.dto.UpdateProfileRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * 프로필 API. 계약의 정본은 docs/api/account-api.md §4다.
 *
 * <p>경로가 두 접두사에 걸쳐 있어 클래스에 {@code @RequestMapping}을 두지 않고 메서드마다
 * 전체 경로를 적는다 — {@code /api/users/**}와 {@code /api/admin/users/**}다.
 *
 * <p><b>{@code GET /api/users/{userId}}만 공개 읽기다.</b> 토큰이 없어도 401이 아니고 타인을
 * 조회해도 403이 아니다({@code ACC-PROF-004}). 허용 목록은
 * {@link com.getit.common.security.SecurityConfig}가 갖고 있고, 그 와일드카드에 삼켜지는
 * {@code /api/users/me}는 같은 파일이 먼저 보호 경로로 선언한다.
 *
 * <p>타인의 닉네임을 바꾸는 경로도, 평점·제재 상태를 쓰는 경로도 <b>존재하지 않는다</b>
 * ({@code ACC-PROF-002}, {@code ACC-PROF-003}). 그 호출은 404다.
 */
@RestController
@Tag(name = "프로필", description = "본인·공개·관리자 프로필 조회와 닉네임 변경")
public class UserProfileController {

    private final UserProfileService userProfileService;

    public UserProfileController(UserProfileService userProfileService) {
        this.userProfileService = userProfileService;
    }

    @GetMapping("/api/users/me")
    @Operation(summary = "본인 프로필 조회",
            description = "제재 상태·재활성화 대기 매물 수·포인트 잔액을 포함한 본인 표현입니다.")
    public MyProfileResponse myProfile() {
        return userProfileService.myProfile();
    }

    @PatchMapping("/api/users/me")
    @Operation(summary = "닉네임 변경",
            description = "version이 필요합니다. 불일치는 409이고 닉네임은 바뀌지 않습니다.")
    public MyProfileResponse changeNickname(@Valid @RequestBody UpdateProfileRequest request) {
        return userProfileService.changeNickname(request);
    }

    @GetMapping("/api/users/{userId}")
    @Operation(summary = "공개 프로필 조회",
            description = "인증이 필요하지 않습니다. 이메일·휴대전화번호·정지 종료 시각·포인트는 담기지 않습니다.")
    @SecurityRequirements
    public PublicProfileResponse publicProfile(@PathVariable Long userId) {
        return userProfileService.publicProfile(userId);
    }

    @GetMapping("/api/admin/users/{userId}")
    @Operation(summary = "관리자의 회원 프로필 조회",
            description = "본인 조회와 같은 필드 집합입니다. USER 역할의 호출은 403입니다.")
    public MyProfileResponse profileForAdmin(@PathVariable Long userId) {
        return userProfileService.profileForAdmin(userId);
    }
}
