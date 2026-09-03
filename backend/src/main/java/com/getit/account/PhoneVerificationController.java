package com.getit.account;

import com.getit.account.dto.PhoneVerificationRequest;
import com.getit.account.dto.PhoneVerificationResponse;
import com.getit.account.dto.PhoneVerifiedResponse;
import com.getit.account.dto.VerifyPhoneRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 휴대전화 인증. 계약의 정본은 docs/api/account-api.md §3다.
 *
 * <p>두 경로 모두 {@code Authorization}이 필수다(본인만). 대상 회원을 지정하는 파라미터는
 * 없다 — {@code phone_verification.user_id}는 인증 사용자로 고정된다.
 *
 * <p><b>인증코드는 어떤 응답에도 없다.</b> SMS 본문으로만 전달되고 DB에는 해시만 남는다.
 */
@RestController
@RequestMapping("/api/phone-verifications")
@Tag(name = "휴대전화 인증", description = "인증코드 발송과 검증")
public class PhoneVerificationController {

    private final PhoneVerificationService phoneVerificationService;

    public PhoneVerificationController(PhoneVerificationService phoneVerificationService) {
        this.phoneVerificationService = phoneVerificationService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "인증코드 발송 요청",
            description = "6자리 코드를 발급하고 SMS로 보냅니다. 같은 사용자의 이전 미검증 코드는 폐기됩니다.")
    public PhoneVerificationResponse request(@Valid @RequestBody PhoneVerificationRequest request) {
        return phoneVerificationService.request(request);
    }

    @PostMapping("/{phoneVerificationId}/verify")
    @Operation(summary = "인증코드 검증",
            description = "성공하면 회원의 번호와 인증 시각을 기록합니다. 5회 실패한 코드는 폐기됩니다.")
    public PhoneVerifiedResponse verify(
            @PathVariable Long phoneVerificationId,
            @Valid @RequestBody VerifyPhoneRequest request) {
        return phoneVerificationService.verify(phoneVerificationId, request);
    }
}
