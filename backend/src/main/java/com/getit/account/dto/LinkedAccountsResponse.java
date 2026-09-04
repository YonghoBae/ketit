package com.getit.account.dto;

/**
 * 본인 계좌 연결 상태. 정본은 docs/api/account-api.md §8 {@code GET /api/linked-accounts}다.
 *
 * <p><b>목록이 아니라 고정 스키마다.</b> 인증 완료 계좌는 사용자당 최대 1건이고 인증 대기도 최신
 * 1건만 의미가 있어 커서 페이지네이션을 쓰지 않는다.
 *
 * <p>둘 다 non-null인 상태가 <b>계좌 교체 진행 중</b>이다({@code ACC-BANK-004}). 그때도 정산
 * 수취 계좌는 여전히 {@code verified} 쪽이다. 계좌가 하나도 없으면 404가 아니라 둘 다 null인 200이다.
 *
 * @param verified 인증 완료 계좌. 없으면 {@code null}
 * @param pending  인증 진행 중 계좌. 없으면 {@code null}
 */
public record LinkedAccountsResponse(
        LinkedAccountResponse verified,
        LinkedAccountResponse pending) {
}
