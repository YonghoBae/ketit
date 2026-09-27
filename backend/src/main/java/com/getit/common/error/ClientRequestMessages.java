package com.getit.common.error;

/**
 * 앱이 보낸 값이 잘못됐을 때 사용자에게 보이는 문구.
 *
 * <p>여기 모인 것은 <b>사용자가 폼에 친 값이 아니라 앱이 스스로 만들어 보낸 값</b>의 검증 실패다
 * — {@code limit}·{@code cursor}·{@code lastReadMessageId}·{@code listingVersion} 같은 쿼리
 * 파라미터와 낙관적 잠금 버전. 서버 {@code message}는 프론트 {@code FieldErrors}가 그대로
 * 화면에 찍으므로, 사용자가 읽고 고칠 수 없는 내부 식별자("limit은 정수여야 합니다")를 그대로
 * 내보내면 안 된다. 사용자가 실제로 할 수 있는 행동 — 화면 새로고침 — 만 말한다.
 *
 * <p>문구를 한곳에 모으는 이유는 같은 상황의 문장이 다섯 파일에 흩어져 갈라지는 것을 막기
 * 위해서다. 필드 이름과 오류코드는 그대로 두므로 로그·테스트로는 원인을 계속 구분할 수 있다.
 */
public final class ClientRequestMessages {

    /** 목록 조회 파라미터({@code limit}·{@code cursor})가 잘못됐을 때. */
    public static final String LIST_RELOAD =
            "목록을 불러오지 못했습니다. 화면을 새로 고친 뒤 다시 시도해 주세요.";

    /** 목록이 아닌 동작의 내부 파라미터(읽음 위치·버전)가 잘못됐을 때. */
    public static final String ACTION_RELOAD =
            "요청을 처리하지 못했습니다. 화면을 새로 고친 뒤 다시 시도해 주세요.";

    private ClientRequestMessages() {
    }
}
