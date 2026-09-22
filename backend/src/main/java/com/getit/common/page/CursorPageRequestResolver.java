package com.getit.common.page;

import com.getit.common.error.ApiException;
import com.getit.common.error.ClientRequestMessages;
import com.getit.common.error.FieldErrorItem;
import java.util.List;
import org.springframework.core.MethodParameter;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

/**
 * {@link CursorPageRequest} 파라미터 바인딩.
 *
 * <p>{@code limit}를 원시 문자열로 직접 읽는 이유는 상태코드 때문이다. 스프링 기본 바인딩에 맡기면
 * 정수가 아닌 값이 {@code MethodArgumentTypeMismatchException} → 400으로 나가지만,
 * §1.3은 <b>{@code limit > 100}이나 정수가 아닌 값을 422</b>로 규정한다.
 * {@code limit}는 스키마에 있는 필드이고 값이 허용 범위를 벗어난 것이므로 422가 맞다(escrow §1.2 (b)).
 *
 * <p>반면 해석할 수 없는 {@code cursor}는 400이다 — 서버가 발급한 불투명 문자열이 아니기 때문이다.
 */
public class CursorPageRequestResolver implements HandlerMethodArgumentResolver {

    private static final String PARAM_CURSOR = "cursor";
    private static final String PARAM_LIMIT = "limit";

    private final CursorCodec cursorCodec;

    public CursorPageRequestResolver(CursorCodec cursorCodec) {
        this.cursorCodec = cursorCodec;
    }

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return CursorPageRequest.class.equals(parameter.getParameterType());
    }

    @Override
    public Object resolveArgument(
            MethodParameter parameter,
            ModelAndViewContainer mavContainer,
            NativeWebRequest webRequest,
            WebDataBinderFactory binderFactory) {

        Cursor cursor = cursorCodec.decode(webRequest.getParameter(PARAM_CURSOR));
        int limit = parseLimit(webRequest.getParameter(PARAM_LIMIT));
        return new CursorPageRequest(cursor, limit);
    }

    private static int parseLimit(String raw) {
        if (raw == null || raw.isBlank()) {
            return CursorPageRequest.DEFAULT_LIMIT;
        }
        int value;
        try {
            value = Integer.parseInt(raw.trim());
        } catch (NumberFormatException e) {
            throw limitInvalid("LIMIT_NOT_AN_INTEGER", ClientRequestMessages.LIST_RELOAD);
        }
        if (value < 1) {
            throw limitInvalid("LIMIT_OUT_OF_RANGE", ClientRequestMessages.LIST_RELOAD);
        }
        if (value > CursorPageRequest.MAX_LIMIT) {
            throw limitInvalid("LIMIT_OUT_OF_RANGE", ClientRequestMessages.LIST_RELOAD);
        }
        return value;
    }

    private static ApiException limitInvalid(String code, String message) {
        return ApiException.validation(List.of(new FieldErrorItem(PARAM_LIMIT, code, message)));
    }
}
