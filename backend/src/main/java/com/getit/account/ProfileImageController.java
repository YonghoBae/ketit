package com.getit.account;

import com.getit.account.dto.ProfileImageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * 프로필 사진 API({@code ACC-PROF-006}). 계약의 정본은 docs/api/account-api.md다.
 *
 * <p><b>변경 경로는 {@code me} 하나뿐이다.</b> 타인의 사진을 바꾸는 경로는 존재하지 않으므로
 * 그런 호출은 403이 아니라 404다({@code ACC-PROF-002}와 같은 방식).
 *
 * <p><b>조회는 공개다.</b> 공개 프로필이 비로그인으로 열리므로 사진도 같이 보여야 앞뒤가 맞는다.
 * 대신 주소가 회원 번호가 아니라 임의 키라 회원 번호를 훑어 사진을 긁어모을 수 없다.
 */
@RestController
@Tag(name = "프로필 사진", description = "등록·교체·삭제와 공개 조회")
public class ProfileImageController {

    private static final long CACHE_SECONDS = 31_536_000L;

    private final ProfileImageService profileImageService;

    public ProfileImageController(ProfileImageService profileImageService) {
        this.profileImageService = profileImageService;
    }

    @PutMapping(value = "/api/users/me/profile-image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "프로필 사진 등록·교체",
            description = "version을 요구하지 않습니다. 응답에 새 version이 들어 있습니다.")
    public ProfileImageResponse upload(@RequestPart("image") MultipartFile image) {
        return profileImageService.upload(image);
    }

    @DeleteMapping("/api/users/me/profile-image")
    @Operation(summary = "프로필 사진 삭제", description = "사진이 없어도 204입니다.")
    public ResponseEntity<Void> delete() {
        profileImageService.delete();
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/user-images/{key}")
    @Operation(summary = "프로필 사진 조회", description = "인증이 필요하지 않습니다.")
    @SecurityRequirements
    public ResponseEntity<Resource> image(@PathVariable String key) {
        Resource resource = profileImageService.readByKey(key);
        // 교체 시 키가 바뀌어 주소가 달라지므로 길게 캐시해도 옛 사진이 남지 않는다.
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.maxAge(Duration.ofSeconds(CACHE_SECONDS)).cachePublic().immutable())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .header("X-Content-Type-Options", "nosniff")
                .body(resource);
    }
}
