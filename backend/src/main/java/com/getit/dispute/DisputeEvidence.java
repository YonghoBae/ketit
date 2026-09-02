package com.getit.dispute;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 분쟁 증빙 파일. 이미지와 영상이 같은 테이블이며 {@code mimeType}으로만 구분한다.
 *
 * <p>영상 전용 테이블을 만들지 않은 이유는, 만들면 목록 조회가 두 테이블을 합쳐야 하고
 * 개수·용량 검증도 두 곳에 생기기 때문이다(order-api.md §5).
 *
 * <p>이 엔터티만 공용 시각 부모를 쓰지 않는다. {@code dispute_evidence}에는 {@code created_at}이
 * 없다 — 파일은 분쟁과 같은 트랜잭션에서 만들어지므로 분쟁의 생성 시각이 곧 이 파일의 시각이고,
 * 컬럼을 하나 더 두면 두 값이 갈라질 자리가 생긴다.
 *
 * <p><b>{@code filePath}는 어떤 응답에도 나가지 않는다</b>(trade-api.md §1.8). 서버 내부
 * 저장 경로가 새면 그 경로 규칙만으로 다른 사람의 증빙을 추측할 수 있다. 파일은 다운로드
 * 엔드포인트로만 제공한다.
 */
@Entity
@Table(name = "dispute_evidence")
public class DisputeEvidence {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "dispute_id", nullable = false)
    private Long disputeId;

    @Column(name = "file_path", nullable = false, length = 512)
    private String filePath;

    @Column(name = "original_name", nullable = false, length = 255)
    private String originalName;

    @Column(name = "mime_type", nullable = false, length = 100)
    private String mimeType;

    @Column(nullable = false)
    private int size;

    protected DisputeEvidence() {
    }

    public static DisputeEvidence of(
            Long disputeId, String filePath, String originalName, String mimeType, int size) {

        DisputeEvidence evidence = new DisputeEvidence();
        evidence.disputeId = disputeId;
        evidence.filePath = filePath;
        evidence.originalName = originalName;
        evidence.mimeType = mimeType;
        evidence.size = size;
        return evidence;
    }

    public boolean isVideo() {
        return mimeType.startsWith("video/");
    }

    public Long getId() {
        return id;
    }

    public Long getDisputeId() {
        return disputeId;
    }

    public String getFilePath() {
        return filePath;
    }

    public String getOriginalName() {
        return originalName;
    }

    public String getMimeType() {
        return mimeType;
    }

    public int getSize() {
        return size;
    }
}
