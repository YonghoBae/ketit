package com.getit.notify.dto;

/**
 * 채널 설정 응답.
 *
 * <p><b>웹 푸시 상태를 넣지 않는다.</b> 이 기기가 구독 중인지는 브라우저가
 * {@code pushManager.getSubscription()}으로 스스로 안다. 서버가 알려주면 "서버는 켜짐인데
 * 이 기기는 아님"을 화면이 따로 처리해야 한다({@code ACC-PUSH-003}).
 */
public record NotificationSettingResponse(boolean sms) {
}
