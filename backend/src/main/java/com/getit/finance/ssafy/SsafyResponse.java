package com.getit.finance.ssafy;

import com.getit.contract.ProviderOutcome;
import java.util.Map;

/**
 * 금융망 한 번의 호출 결과.
 *
 * <p>{@code responseCode}를 열어 두는 이유는 1원 인증 검증 하나 때문이다 — {@code A1086}(발급
 * 기록 없음)과 {@code A1088}(코드 불일치)이 <b>원 송금의 도달 여부</b>를 가르고, 그 판별이
 * 재송금 없는 복구의 유일한 근거다(계약 문서 CAP-10). 코드 문자열은 이 패키지 밖으로 나가지
 * 않고 도메인 사유로 옮겨진다.
 *
 * @param outcome      {@code UNKNOWN}이면 <b>원 호출을 재전송하지 않는다</b>
 * @param responseCode 제공자 응답코드. 성공은 {@code H0000}. 판별 불가면 {@code null}
 * @param rec          응답 {@code REC}. 없으면 빈 맵
 */
record SsafyResponse(ProviderOutcome outcome, String responseCode, Map<String, Object> rec) {

    static SsafyResponse succeeded(String responseCode, Map<String, Object> rec) {
        return new SsafyResponse(ProviderOutcome.SUCCEEDED, responseCode, rec);
    }

    static SsafyResponse failed(String responseCode) {
        return new SsafyResponse(ProviderOutcome.FAILED, responseCode, Map.of());
    }

    static SsafyResponse unknown() {
        return new SsafyResponse(ProviderOutcome.UNKNOWN, null, Map.of());
    }

    boolean isSucceeded() {
        return outcome == ProviderOutcome.SUCCEEDED;
    }

    String recString(String field) {
        Object value = rec.get(field);
        return value == null ? null : String.valueOf(value);
    }
}
