package com.getit.dispute;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * MP4 메타데이터 판독의 단위 테스트. 정본은 order-api.md §5다.
 *
 * <p>DB도 HTTP도 쓰지 않는다. 이 판정이 증빙 검증의 근거이고, 실패하면 30초 제한이 조용히
 * 무력화되므로 경계를 빠르게 여러 번 확인할 수 있어야 한다.
 */
class Mp4ProbeTest {

    @Test
    @DisplayName("timescale과 duration으로 재생 길이를 읽는다")
    void readsDuration() {
        assertThat(Mp4Probe.durationSeconds(Mp4Fixtures.h264(12.5)))
                .hasValueSatisfying(seconds -> assertThat(seconds).isEqualTo(12.5));
    }

    @Test
    @DisplayName("영상 코덱이 H.264인지 구분한다")
    void detectsCodec() {
        assertThat(Mp4Probe.isH264(Mp4Fixtures.h264(3))).isTrue();
        assertThat(Mp4Probe.isH264(Mp4Fixtures.notH264(3))).isFalse();
    }

    @Test
    @DisplayName("MP4가 아닌 바이트에서는 아무것도 읽지 않는다")
    void rejectsNonMp4() {
        assertThat(Mp4Probe.looksLikeMp4(Mp4Fixtures.jpeg())).isFalse();
        assertThat(Mp4Probe.looksLikeMp4(Mp4Fixtures.notMedia())).isFalse();
        assertThat(Mp4Probe.looksLikeMp4(Mp4Fixtures.h264(1))).isTrue();
    }

    @Test
    @DisplayName("메타데이터가 없으면 통과가 아니라 판정 불가다")
    void missingMetadataIsNotSuccess() {
        // ftyp만 있고 moov가 없는 파일 — 길이를 알 수 없다.
        byte[] truncated = new byte[]{0, 0, 0, 12, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'};

        assertThat(Mp4Probe.looksLikeMp4(truncated)).isTrue();
        assertThat(Mp4Probe.durationSeconds(truncated)).isEmpty();
        assertThat(Mp4Probe.isH264(truncated)).isFalse();
    }

    @Test
    @DisplayName("깨진 박스 크기에도 무한 루프에 빠지지 않는다")
    void survivesMalformedBoxes() {
        // 크기가 헤더보다 작다고 주장하는 박스.
        byte[] malformed = new byte[]{0, 0, 0, 2, 'm', 'o', 'o', 'v', 0, 0, 0, 0};

        assertThat(Mp4Probe.durationSeconds(malformed)).isEmpty();
        assertThat(Mp4Probe.isH264(malformed)).isFalse();
    }
}
