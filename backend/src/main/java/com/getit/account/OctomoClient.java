package com.getit.account;

/**
 * OCTOMO 제공자 호출. 계약의 정본은 docs/integrations/octomo-contract.md다.
 *
 * <p>인터페이스를 두는 이유는 테스트다 — 호출 예산이 유한하고(무료 월 10,000건) 통합 테스트가
 * 외부 가용성에 묶이면 안 되므로, 테스트는 이 인터페이스를 스텁으로 갈아 끼운다.
 */
public interface OctomoClient {

    /**
     * 그 번호에서 그 본문의 문자가 조회 창 안에 들어왔는지.
     *
     * @param mobileNum {@code 010}으로 시작하는 11자리 숫자
     * @param text      완전 일치해야 하는 본문 (예: {@code "GETIT 482913"})
     */
    boolean messageExists(String mobileNum, String text);

    /** 본문이 채워진 문자 앱을 여는 QR 코드. {@code data:image/png;base64,...} 형태다. */
    String qrCodeDataUrl(String text);
}
