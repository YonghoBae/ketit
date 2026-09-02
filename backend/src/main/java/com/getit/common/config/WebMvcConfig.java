package com.getit.common.config;

import com.getit.common.idempotency.IdempotencyInterceptor;
import com.getit.common.idempotency.IdempotencyService;
import com.getit.common.page.CursorCodec;
import com.getit.common.page.CursorPageRequestResolver;
import com.getit.common.security.CurrentUserProvider;
import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 공통 요청 처리 구성.
 *
 * <ul>
 *   <li>{@code CursorPageRequest} 파라미터 바인딩 — trade-api.md §1.3</li>
 *   <li>{@code @Idempotent} 엔드포인트의 멱등 판정 — trade-api.md §1.5</li>
 * </ul>
 */
@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

    private final CursorCodec cursorCodec;
    private final IdempotencyService idempotencyService;
    private final CurrentUserProvider currentUserProvider;

    public WebMvcConfig(
            CursorCodec cursorCodec,
            IdempotencyService idempotencyService,
            CurrentUserProvider currentUserProvider) {
        this.cursorCodec = cursorCodec;
        this.idempotencyService = idempotencyService;
        this.currentUserProvider = currentUserProvider;
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new CursorPageRequestResolver(cursorCodec));
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new IdempotencyInterceptor(idempotencyService, currentUserProvider))
                .addPathPatterns("/api/**");
    }
}
