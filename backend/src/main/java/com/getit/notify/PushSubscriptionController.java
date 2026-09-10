package com.getit.notify;

import com.getit.common.web.QueryParameters;
import com.getit.notify.dto.PushSubscriptionRequest;
import com.getit.notify.dto.VapidPublicKeyResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 웹 푸시 구독 API. 계약의 정본은 docs/api/account-api.md다.
 *
 * <p>공개키 조회는 인증이 없다 — 공개값이고, 브라우저가 구독을 만들기 <b>전에</b> 필요하다.
 */
@RestController
@RequestMapping("/api/push")
@Tag(name = "웹 푸시", description = "구독 등록·해지와 VAPID 공개키")
public class PushSubscriptionController {

    private final PushSubscriptionService subscriptionService;
    private final WebPushProperties properties;

    public PushSubscriptionController(PushSubscriptionService subscriptionService,
            WebPushProperties properties) {
        this.subscriptionService = subscriptionService;
        this.properties = properties;
    }

    @GetMapping("/vapid-public-key")
    @Operation(summary = "VAPID 공개키",
            description = "브라우저가 구독을 만들 때 필요합니다. 키가 설정되지 않은 환경에서는 빈 문자열입니다.")
    public VapidPublicKeyResponse vapidPublicKey() {
        return new VapidPublicKeyResponse(properties.isConfigured() ? properties.publicKey() : "");
    }

    @PostMapping("/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "구독 등록",
            description = "같은 endpoint로 다시 등록해도 행이 늘지 않고 소유 회원만 갱신됩니다.")
    public void register(@RequestBody PushSubscriptionRequest request) {
        subscriptionService.register(request);
    }

    @DeleteMapping("/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "구독 해지", description = "이미 없는 구독이어도 204입니다.")
    public void unregister(@RequestParam String endpoint, HttpServletRequest request) {
        QueryParameters.requireOnly(request, "endpoint");
        subscriptionService.unregister(endpoint);
    }
}
