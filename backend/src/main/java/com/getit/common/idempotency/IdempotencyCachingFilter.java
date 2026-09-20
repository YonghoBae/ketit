package com.getit.common.idempotency;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;

/**
 * {@code Idempotency-Key}가 실린 요청만 본문·응답을 캐시한다.
 *
 * <p>{@link IdempotencyInterceptor}가 요청 본문으로 지문을 계산하고, 처리가 끝난 뒤
 * 응답 본문을 원 응답으로 저장하려면 둘 다 다시 읽을 수 있어야 한다.
 * 헤더가 없는 요청은 감싸지 않는다 — 대부분의 트래픽에 불필요한 버퍼링을 걸지 않기 위해서다.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class IdempotencyCachingFilter extends OncePerRequestFilter {

    /** 멱등 판정을 마친 응답 래퍼를 인터셉터에게 넘기는 요청 속성 키. */
    public static final String RESPONSE_WRAPPER_ATTRIBUTE =
            IdempotencyCachingFilter.class.getName() + ".responseWrapper";
    /** 캐시된 요청 본문을 인터셉터에게 넘기는 요청 속성 키. */
    public static final String REQUEST_BODY_ATTRIBUTE =
            IdempotencyCachingFilter.class.getName() + ".requestBody";

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        if (request.getHeader(IdempotencyInterceptor.HEADER) == null) {
            filterChain.doFilter(request, response);
            return;
        }

        CachedBodyHttpServletRequest cachedRequest = new CachedBodyHttpServletRequest(request);
        ContentCachingResponseWrapper cachedResponse = new ContentCachingResponseWrapper(response);
        cachedRequest.setAttribute(REQUEST_BODY_ATTRIBUTE, cachedRequest.body());
        cachedRequest.setAttribute(RESPONSE_WRAPPER_ATTRIBUTE, cachedResponse);

        try {
            filterChain.doFilter(cachedRequest, cachedResponse);
        } finally {
            cachedResponse.copyBodyToResponse();
        }
    }
}
