package com.getit.dispute;

import com.getit.common.error.ApiException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * 증빙 파일 검증. 정본은 docs/api/order-api.md §5의 검증표다.
 *
 * <h2>하나라도 걸리면 어떤 파일도 디스크에 쓰지 않는다</h2>
 * 검증을 전부 끝낸 뒤에야 저장이 시작된다. 통과한 것부터 저장하면, 세 번째 파일에서 걸렸을 때
 * 앞의 두 개가 어느 분쟁에도 매달리지 않은 채 디스크에 남는다. 그걸 지울 회수 작업을
 * 만들지 않기 위해 순서를 이렇게 둔다.
 *
 * <h2>형식은 확장자가 아니라 실제 바이트로 판정한다</h2>
 * 확장자와 {@code Content-Type} 헤더는 둘 다 요청자가 정하는 값이라 근거가 못 된다.
 * {@code .jpg}로 올린 실행 파일이 통과하면 그것을 그대로 내려주는 다운로드 엔드포인트가
 * 배포 경로가 된다.
 */
@Component
public class EvidenceValidator {

    private static final int MAX_IMAGES = 3;
    private static final int MAX_VIDEOS = 1;
    private static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    private static final int MAX_VIDEO_BYTES = 20 * 1024 * 1024;
    private static final double MAX_VIDEO_SECONDS = 30.0;

    /**
     * {@code dispute_evidence.original_name} VARCHAR(255)와 같은 값이다. 자바 {@code length()}는
     * UTF-16 코드유닛, MySQL은 문자를 세므로 이 검사가 컬럼보다 항상 엄격하다 — 이모지가 섞인
     * 파일명이 여기를 통과하고 INSERT에서 터지는 일이 없다. <b>올리려면 컬럼도 같이 올려야 한다.</b>
     */
    private static final int MAX_FILE_NAME_LENGTH = 255;

    /** MP4 박스 구조를 훑는 데 필요한 앞부분만 읽는다. {@code moov}가 뒤에 오면 그만큼 더 본다. */
    private static final int MP4_PROBE_BYTES = 4 * 1024 * 1024;

    public static final String JPEG = "image/jpeg";
    public static final String PNG = "image/png";
    public static final String MP4 = "video/mp4";

    /**
     * 파트 전체를 검증하고 저장 가능한 목록을 돌려준다.
     *
     * @throws ApiException 422. 코드는 order-api.md §5의 검증표 그대로다
     */
    public List<ValidatedFile> validate(List<MultipartFile> parts) {
        if (parts == null || parts.isEmpty()) {
            return List.of();
        }
        List<ValidatedFile> validated = new ArrayList<>(parts.size());
        int images = 0;
        int videos = 0;

        for (MultipartFile part : parts) {
            if (part == null || part.isEmpty()) {
                continue;
            }
            String mime = sniff(part);
            if (mime == null) {
                throw DisputeErrors.evidenceTypeNotAllowed();
            }
            if (MP4.equals(mime)) {
                videos++;
                if (videos > MAX_VIDEOS) {
                    throw DisputeErrors.videoTooMany();
                }
                if (part.getSize() > MAX_VIDEO_BYTES) {
                    throw DisputeErrors.evidenceTooLarge();
                }
                requirePlayableWithinLimit(part);
            } else {
                images++;
                if (images > MAX_IMAGES) {
                    throw DisputeErrors.evidenceTooMany();
                }
                if (part.getSize() > MAX_IMAGE_BYTES) {
                    throw DisputeErrors.evidenceTooLarge();
                }
            }
            validated.add(new ValidatedFile(part, mime, fileName(part)));
        }
        return validated;
    }

    /**
     * 매직 바이트로 형식을 정한다.
     *
     * <ul>
     *   <li>JPEG — {@code FF D8 FF}</li>
     *   <li>PNG — {@code 89 50 4E 47 0D 0A 1A 0A}</li>
     *   <li>MP4 — 4바이트 뒤에 {@code ftyp}</li>
     * </ul>
     *
     * @return 허용 형식이면 그 MIME, 아니면 {@code null}
     */
    private static String sniff(MultipartFile part) {
        byte[] head = read(part, 16);
        if (head.length >= 3
                && (head[0] & 0xFF) == 0xFF && (head[1] & 0xFF) == 0xD8 && (head[2] & 0xFF) == 0xFF) {
            return JPEG;
        }
        if (head.length >= 8
                && (head[0] & 0xFF) == 0x89 && head[1] == 'P' && head[2] == 'N' && head[3] == 'G'
                && (head[4] & 0xFF) == 0x0D && (head[5] & 0xFF) == 0x0A
                && (head[6] & 0xFF) == 0x1A && (head[7] & 0xFF) == 0x0A) {
            return PNG;
        }
        if (Mp4Probe.looksLikeMp4(head)) {
            return MP4;
        }
        return null;
    }

    /**
     * 재생 길이 30초 이하이고 영상 코덱이 H.264여야 한다.
     *
     * <p>둘 중 하나라도 읽을 수 없으면 <b>통과시키지 않는다.</b> "판정할 수 없으니 넘어간다"로
     * 두면 메타데이터를 지운 파일이 전부 검증을 우회한다.
     */
    private void requirePlayableWithinLimit(MultipartFile part) {
        byte[] head = read(part, MP4_PROBE_BYTES);
        if (!Mp4Probe.isH264(head)) {
            throw DisputeErrors.evidenceTypeNotAllowed();
        }
        double seconds = Mp4Probe.durationSeconds(head)
                .orElseThrow(DisputeErrors::evidenceTypeNotAllowed);
        if (seconds > MAX_VIDEO_SECONDS) {
            throw DisputeErrors.videoTooLong();
        }
    }

    /**
     * 저장할 파일명. 요청자가 정하는 값이라 경로와 길이를 여기서 끊는다 — 디렉터리 성분을 버리고
     * 컬럼 길이를 넘으면 받지 않는다. 채팅 이미지({@code ChatImageStorage})와 같은 규칙이다.
     */
    private static String fileName(MultipartFile part) {
        String name = part.getOriginalFilename();
        name = name == null ? "" : name.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1);
        if (name.isBlank() || name.length() > MAX_FILE_NAME_LENGTH
                || name.chars().anyMatch(Character::isISOControl)) {
            throw DisputeErrors.validation("evidence", "FILE_NAME_INVALID",
                    "파일 이름이 너무 길거나 사용할 수 없는 문자가 있습니다. 이름을 줄여서 다시 올려 주세요.");
        }
        return name;
    }

    private static byte[] read(MultipartFile part, int limit) {
        try (var in = part.getInputStream()) {
            return Mp4Probe.readHead(in, limit);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /**
     * 검증을 통과한 파트와 <b>실제 바이트로 판정한</b> MIME, 그리고 길이·경로를 끊어 낸 파일명.
     * 저장은 이 값을 쓴다 — {@code part.getOriginalFilename()}을 다시 읽으면 검증을 우회한다.
     */
    public record ValidatedFile(MultipartFile part, String mimeType, String fileName) {
    }
}
