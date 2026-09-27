package com.getit.account.dto;

/**
 * 사진 업로드 응답({@code ACC-PROF-006}).
 *
 * <p><b>{@code version}을 함께 돌려주는 이유가 있다.</b> {@code user}에 {@code @Version}이 있어
 * 사진 변경이 버전을 올린다. 닉네임 저장은 버전을 함께 보내므로({@code ACC-PROF-002}), 화면이
 * 옛 버전을 들고 있으면 업로드 직후 닉네임 저장이 409가 된다. 새 버전을 즉시 돌려줘 화면이
 * 이를 흡수한다.
 */
public record ProfileImageResponse(String profileImageUrl, int version) {

    /** 키를 조회 경로로 바꾼다. 사진이 없으면 {@code null}이다. */
    public static String urlOf(String profileImageKey) {
        return profileImageKey == null ? null : "/api/user-images/" + profileImageKey;
    }
}
