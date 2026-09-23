package com.getit.chat;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.error.FieldErrorItem;
import java.util.List;
import org.springframework.http.HttpStatus;

final class ChatErrors {
    private ChatErrors() { }
    static ApiException malformed() { return ApiException.of(ErrorCode.MALFORMED_REQUEST); }
    static ApiException invalid(String field, String message) {
        return ApiException.validation(List.of(new FieldErrorItem(field, "INVALID", message)));
    }
    static ApiException roomNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "CHAT_ROOM_NOT_FOUND", "채팅방을 찾을 수 없습니다.");
    }
    static ApiException disputeChatNotFound() {
        return ApiException.of(HttpStatus.NOT_FOUND, "DISPUTE_CHAT_NOT_FOUND",
                "분쟁에 연결된 거래 채팅을 찾을 수 없습니다.");
    }
    static ApiException forbidden() {
        return ApiException.of(HttpStatus.FORBIDDEN, "ROOM_ACCESS_FORBIDDEN", "채팅방 참여자만 접근할 수 있습니다.");
    }
    static ApiException orderInProgress() {
        return ApiException.of(HttpStatus.CONFLICT, "ORDER_IN_PROGRESS",
                "거래가 진행 중인 채팅방은 삭제할 수 없습니다.");
    }
    static ApiException image(String code, String message) {
        return ApiException.of(HttpStatus.UNPROCESSABLE_ENTITY, code, message);
    }
}
