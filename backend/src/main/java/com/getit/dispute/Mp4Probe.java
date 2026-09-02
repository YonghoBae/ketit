package com.getit.dispute;

import java.io.IOException;
import java.io.InputStream;
import java.util.Optional;

/**
 * MP4 컨테이너에서 재생 길이와 영상 코덱을 읽는다. 정본은 order-api.md §5다.
 *
 * <p><b>서버는 재인코딩하지 않는다.</b> 컨테이너 메타데이터만 읽는다 — 30초짜리 검증을 위해
 * 20MB 영상을 디코딩하면 그 자체가 자원 소모 공격 통로가 된다.
 *
 * <p>외부 라이브러리를 쓰지 않는 이유는 필요한 것이 두 개뿐이기 때문이다. {@code mvhd}
 * 박스의 {@code timescale}·{@code duration}과, {@code stsd} 안에 {@code avc1} 샘플 엔트리가
 * 있는지. 미디어 라이브러리 하나를 끌어오면 그 의존성의 CVE를 계속 따라다녀야 한다.
 *
 * <p>박스 구조를 재귀로 훑는다. 알 수 없는 박스는 크기만큼 건너뛴다 — 관대하게 읽되
 * <b>찾는 것이 없으면 통과시키지 않는다.</b>
 */
public final class Mp4Probe {

    /** 컨테이너 박스만 안으로 들어간다. 나머지는 내용이 아니라 크기만 본다. */
    private static final java.util.Set<String> CONTAINERS =
            java.util.Set.of("moov", "trak", "mdia", "minf", "stbl");

    /** 8바이트 헤더(크기 4 + 타입 4). */
    private static final int HEADER_SIZE = 8;

    /** 손상되거나 악의적인 파일이 무한히 중첩되는 것을 막는다. */
    private static final int MAX_DEPTH = 8;

    private Mp4Probe() {
    }

    /**
     * @return 재생 길이(초). 읽을 수 없으면 {@code empty} — 그 경우 호출자가 거절한다
     */
    public static Optional<Double> durationSeconds(byte[] bytes) {
        Movie movie = new Movie();
        walk(bytes, 0, bytes.length, 0, movie);
        if (movie.timescale <= 0 || movie.duration < 0) {
            return Optional.empty();
        }
        return Optional.of((double) movie.duration / movie.timescale);
    }

    /**
     * 영상 트랙이 H.264({@code avc1})인지.
     *
     * <p>컨테이너가 MP4여도 코덱은 여러 가지일 수 있다. 문서가 H.264만 허용하므로 여기서
     * 함께 본다 — 확장자나 {@code Content-Type} 헤더는 요청자가 정하는 값이라 근거가 못 된다.
     */
    public static boolean isH264(byte[] bytes) {
        Movie movie = new Movie();
        walk(bytes, 0, bytes.length, 0, movie);
        return movie.avc1;
    }

    /** 파일 시작 바이트가 MP4 컨테이너인지({@code ....ftyp}). */
    public static boolean looksLikeMp4(byte[] bytes) {
        return bytes.length >= 12 && "ftyp".equals(type(bytes, 4));
    }

    private static void walk(byte[] b, int from, int to, int depth, Movie movie) {
        if (depth > MAX_DEPTH) {
            return;
        }
        int offset = from;
        while (offset + HEADER_SIZE <= to) {
            long size = readUInt32(b, offset);
            String type = type(b, offset + 4);
            int header = HEADER_SIZE;

            if (size == 1) {
                // 64비트 확장 크기. 헤더가 16바이트로 늘어난다.
                if (offset + 16 > to) {
                    return;
                }
                size = readUInt64(b, offset + 8);
                header = 16;
            } else if (size == 0) {
                // 0은 "파일 끝까지"라는 뜻이다.
                size = to - offset;
            }
            if (size < header || offset + size > to) {
                return;
            }

            int contentStart = offset + header;
            int contentEnd = (int) (offset + size);

            if ("mvhd".equals(type)) {
                readMvhd(b, contentStart, contentEnd, movie);
            } else if ("stsd".equals(type)) {
                movie.avc1 |= containsAvc1(b, contentStart, contentEnd);
            } else if (CONTAINERS.contains(type)) {
                walk(b, contentStart, contentEnd, depth + 1, movie);
            }
            offset = contentEnd;
        }
    }

    /**
     * {@code mvhd}는 버전 0이면 32비트, 1이면 64비트 시각·길이를 쓴다.
     *
     * <p>레이아웃: 버전(1) + 플래그(3) + 생성(4|8) + 수정(4|8) + timescale(4) + duration(4|8).
     */
    private static void readMvhd(byte[] b, int start, int end, Movie movie) {
        if (start + 4 > end) {
            return;
        }
        int version = b[start] & 0xFF;
        int cursor = start + 4;

        if (version == 1) {
            cursor += 16;
            if (cursor + 12 > end) {
                return;
            }
            movie.timescale = readUInt32(b, cursor);
            movie.duration = readUInt64(b, cursor + 4);
        } else {
            cursor += 8;
            if (cursor + 8 > end) {
                return;
            }
            movie.timescale = readUInt32(b, cursor);
            movie.duration = readUInt32(b, cursor + 4);
        }
    }

    /**
     * {@code stsd} 내용에서 {@code avc1} 네 글자를 찾는다.
     *
     * <p>샘플 엔트리 구조를 완전히 파싱하지 않는 이유는 필요한 답이 예/아니오 하나이기
     * 때문이다. {@code stsd} 안이라는 좁은 범위에서만 보므로 오탐 여지가 크지 않다.
     */
    private static boolean containsAvc1(byte[] b, int start, int end) {
        for (int i = start; i + 4 <= end; i++) {
            if ("avc1".equals(type(b, i))) {
                return true;
            }
        }
        return false;
    }

    private static String type(byte[] b, int offset) {
        if (offset + 4 > b.length) {
            return "";
        }
        return new String(b, offset, 4, java.nio.charset.StandardCharsets.ISO_8859_1);
    }

    private static long readUInt32(byte[] b, int offset) {
        return ((long) (b[offset] & 0xFF) << 24)
                | ((b[offset + 1] & 0xFF) << 16)
                | ((b[offset + 2] & 0xFF) << 8)
                | (b[offset + 3] & 0xFF);
    }

    private static long readUInt64(byte[] b, int offset) {
        long value = 0;
        for (int i = 0; i < 8; i++) {
            value = (value << 8) | (b[offset + i] & 0xFF);
        }
        return value;
    }

    /** 파일 앞부분만 읽어 판정한다. 20MB 전체를 메모리에 올리지 않기 위한 것이다. */
    public static byte[] readHead(InputStream in, int limit) throws IOException {
        return in.readNBytes(limit);
    }

    private static final class Movie {
        private long timescale;
        private long duration = -1;
        private boolean avc1;
    }
}
