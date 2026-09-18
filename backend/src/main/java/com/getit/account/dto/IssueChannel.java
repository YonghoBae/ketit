package com.getit.account.dto;

/**
 * 인증 발급 요청이 어느 화면에서 왔는가.
 *
 * <p>QR 발급도 제공자 호출 예산을 쓰므로 필요한 쪽에서만 요청한다. 모바일은 {@code sms:} URI를
 * 그냥 누르면 되고 그 문자열은 서버가 조립하므로 호출이 필요 없다.
 */
public enum IssueChannel {

    /** 기본값. {@code sms:} URI만 내려간다. */
    MOBILE,

    /** 폰으로 스캔할 QR이 필요하다. */
    PC
}
