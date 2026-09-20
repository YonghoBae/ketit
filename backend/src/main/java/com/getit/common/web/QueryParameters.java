package com.getit.common.web;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Set;

/**
 * 스키마에 없는 쿼리 파라미터를 거절한다. 정본은 escrow-order-requirements.md §1.2 (a)다.
 *
 * <p>규칙은 본문 필드와 같다 — <b>모르는 것은 조용히 무시하지 않고 400이다.</b> 무시하면
 * 요청자는 필터가 적용됐다고 믿는데 서버는 전체를 돌려준다. 오타 하나로 "내 주문만 보려던
 * 화면"이 조용히 다른 것을 보여주는 종류의 사고다.
 *
 * <p>스프링은 본문에 대해서는 {@code fail-on-unknown-properties}로 이걸 해 주지만 쿼리
 * 파라미터에는 같은 장치가 없다. 그래서 명시적으로 검사한다.
 */
public final class QueryParameters {

    private QueryParameters() {
    }

    /**
     * 허용 목록에 없는 파라미터가 하나라도 있으면 400 {@code MALFORMED_REQUEST}다.
     *
     * @param allowed 이 엔드포인트가 읽는 파라미터 이름 전부
     */
    public static void requireOnly(HttpServletRequest request, String... allowed) {
        Set<String> allowedNames = Set.of(allowed);
        for (String name : request.getParameterMap().keySet()) {
            if (!allowedNames.contains(name)) {
                throw ApiException.of(ErrorCode.MALFORMED_REQUEST,
                        "알 수 없는 쿼리 파라미터입니다: " + name);
            }
        }
    }
}
