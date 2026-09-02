package com.getit.performance;

import com.getit.common.error.ApiException;
import org.springframework.http.HttpStatus;

/**
 * 공연 카탈로그 영역의 도메인 오류.
 *
 * <p>영역별 오류코드는 공통 {@code ErrorCode} enum에 추가하지 않는다. 세 영역이 각자의 코드를
 * 공통 enum에 밀어넣으면 그 파일이 상시 머지 충돌 지점이 되기 때문이다. 대신 영역마다 이런
 * 팩토리를 하나 두고 문자열 코드를 {@link ApiException}에 싣는다.
 */
public final class PerformanceErrors {

    private PerformanceErrors() {
    }

    /**
     * 해당 {@code performance} 행이 없다. 아직 적재되지 않은 공연도 여기 해당한다.
     *
     * <p>404를 쓰는 이유는 소유 개념이 없는 공개 읽기이기 때문이다 — 누구에게도 존재하지 않는
     * 리소스다(escrow-order-requirements.md §1.2 (d)). 소유 리소스였다면 403이었을 것이다.
     */
    public static ApiException performanceNotFound() {
        return ApiException.of(
                HttpStatus.NOT_FOUND,
                "PERFORMANCE_NOT_FOUND",
                "공연 정보를 찾을 수 없습니다.");
    }
}
