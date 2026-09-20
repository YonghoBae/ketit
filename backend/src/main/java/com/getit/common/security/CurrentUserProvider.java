package com.getit.common.security;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * 현재 요청의 호출자를 서비스 계층에 공급한다.
 *
 * <p>컨트롤러가 {@code userId}를 파라미터로 넘겨받는 대신 이 빈을 생성자 주입으로 받는다
 * (docs/conventions/backend-spring-convention.md §1).
 */
@Component
public class CurrentUserProvider {

    /** 인증된 호출자. 없으면 401. */
    public AuthPrincipal require() {
        AuthPrincipal principal = findPrincipal();
        if (principal == null) {
            throw ApiException.of(ErrorCode.UNAUTHENTICATED);
        }
        return principal;
    }

    public Long requireUserId() {
        return require().userId();
    }

    /** 인증 여부가 선택적인 경로용. 미인증이면 {@code null}. */
    public AuthPrincipal findPrincipal() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            return null;
        }
        return authentication.getPrincipal() instanceof AuthPrincipal principal ? principal : null;
    }

    /**
     * 소유 조건 검사. 소유자가 아니고 관리자도 아니면 403이다 — 존재를 은닉하는 404로 바꾸지 않는다
     * (escrow-order-requirements.md §1.2 (c)).
     */
    public void requireOwner(Long ownerUserId) {
        AuthPrincipal principal = require();
        if (principal.isAdmin()) {
            return;
        }
        if (!principal.userId().equals(ownerUserId)) {
            throw ApiException.of(ErrorCode.FORBIDDEN);
        }
    }
}
