package com.getit.dispute.dto;

import com.getit.dispute.DisputeEvidence;

/**
 * 증빙 항목. <b>{@code filePath}가 없다</b>(trade-api.md §1.8).
 *
 * <p>{@code downloadUrl}만 준다. 서버 내부 경로가 새면 그 규칙만으로 다른 분쟁의 증빙을
 * 추측할 수 있고, 다운로드 엔드포인트가 하는 소유 검사를 우회할 길이 생긴다.
 */
public record EvidenceItem(
        Long id, String originalName, String mimeType, int size, String downloadUrl) {

    public static EvidenceItem of(DisputeEvidence evidence) {
        return new EvidenceItem(
                evidence.getId(),
                evidence.getOriginalName(),
                evidence.getMimeType(),
                evidence.getSize(),
                "/api/disputes/" + evidence.getDisputeId() + "/evidence/" + evidence.getId());
    }
}
