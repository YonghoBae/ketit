package com.getit.dispute;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import java.util.List;
import org.springframework.http.HttpStatus;

/**
 * 분쟁 영역의 도메인 오류. 정본은 docs/api/trade-api.md §4·§5와 order-api.md §4~§6.3이다.
 *
 * <p>상태 충돌 코드를 잘게 나눈 것이 의도다. {@code AUTO_CONFIRM_PASSED}와
 * {@code SETTLEMENT_ALREADY_TRANSFERRED}와 {@code DISPUTE_ALREADY_RESOLVED}는 사용자가 할 수
 * 있는 다음 행동이 전부 다르다 — 각각 "너무 늦었다", "돈이 이미 나갔다", "이미 판정이 끝났다"다.
 * 하나로 묶으면 화면이 아무 안내도 하지 못한다.
 */
public final class DisputeErrors {

    private DisputeErrors() {
    }

    public static ApiException disputeNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "DISPUTE_NOT_FOUND", "분쟁을 찾을 수 없습니다.");
    }

    /** 다른 분쟁의 증빙 id를 끼워 넣은 경우도 여기다. 존재 여부를 알려 주지 않는다. */
    public static ApiException evidenceNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "EVIDENCE_NOT_FOUND", "증빙을 찾을 수 없습니다.");
    }

    /**
     * 공연 시작 +24시간이 지났다. <b>404가 아니라 409다</b>({@code ESCROW-DISPUTE-005}) —
     * 없는 기능이 아니라 시한이 지난 상태 충돌이다.
     */
    public static ApiException autoConfirmPassed() {
        return ApiException.of(HttpStatus.CONFLICT, "AUTO_CONFIRM_PASSED",
                "분쟁 접수 기한이 지났습니다.");
    }

    /** 판매자에게 나간 돈을 되찾을 수단이 없다. 그래서 접수 자체를 받지 않는다. */
    public static ApiException settlementAlreadyTransferred() {
        return ApiException.of(HttpStatus.CONFLICT, "SETTLEMENT_ALREADY_TRANSFERRED",
                "정산이 이미 완료되어 분쟁을 접수할 수 없습니다.");
    }

    public static ApiException disputeAlreadyOpen() {
        return ApiException.of(HttpStatus.CONFLICT, "DISPUTE_ALREADY_OPEN",
                "이미 접수된 분쟁이 있습니다.");
    }

    /** 주문당 분쟁은 이력을 통틀어 하나다. 판정을 뒤집는 경로를 만들지 않는다. */
    public static ApiException disputeAlreadyResolved() {
        return ApiException.of(HttpStatus.CONFLICT, "DISPUTE_ALREADY_RESOLVED",
                "이미 판정이 끝난 주문입니다.");
    }

    public static ApiException disputeNotOpen() {
        return ApiException.of(HttpStatus.CONFLICT, "DISPUTE_NOT_OPEN",
                "이미 판정이 끝난 분쟁입니다.");
    }

    /** 스탠딩은 연석 개념이 없다. */
    public static ApiException adjacencyNotApplicable() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "ADJACENCY_NOT_APPLICABLE",
                "이 매물에는 연석 분쟁이 성립하지 않습니다.");
    }

    /** 판매자가 연석을 보증하지 않은 매물에는 허위 연석 분쟁이 성립하지 않는다. */
    public static ApiException adjacencyNotAttested() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "ADJACENCY_NOT_ATTESTED",
                "판매자가 연석을 표기하지 않은 매물입니다.");
    }

    public static ApiException evidenceTooMany() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "EVIDENCE_TOO_MANY",
                "이미지는 최대 3장까지 첨부할 수 있습니다.");
    }

    public static ApiException videoTooMany() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "VIDEO_TOO_MANY",
                "영상은 1개까지 첨부할 수 있습니다.");
    }

    public static ApiException evidenceTooLarge() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "EVIDENCE_TOO_LARGE",
                "이미지는 5MB, 영상은 20MB까지 첨부할 수 있습니다.");
    }

    public static ApiException evidenceTypeNotAllowed() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "EVIDENCE_TYPE_NOT_ALLOWED",
                "JPG·PNG 이미지와 H.264 MP4 영상만 첨부할 수 있습니다.");
    }

    public static ApiException videoTooLong() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "VIDEO_TOO_LONG",
                "영상은 30초 이하만 첨부할 수 있습니다.");
    }

    public static ApiException validation(String field, String code, String message) {
        return ApiException.validation(List.of(new FieldErrorItem(field, code, message)));
    }
}
