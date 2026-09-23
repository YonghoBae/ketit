package com.getit.listing.ocr;

import com.getit.common.time.Kst;
import java.text.Normalizer;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

@Service
public class TicketOcrService {
    private static final Set<String> KEYS = Set.of("performanceQuery", "sessionStartsAt", "seatType", "seatGrade", "floor", "zone", "rowNo", "seatNumbers", "entryNo", "faceValue");
    private final OpenAiTicketReader reader;
    private final JdbcClient jdbc;

    public TicketOcrService(OpenAiTicketReader reader, JdbcClient jdbc) {
        this.reader = reader;
        this.jdbc = jdbc;
    }

    // 외부 호출을 포함하므로 @Transactional을 붙이지 않는다. 카탈로그는 SELECT만 실행한다.
    public OcrResponse extract(byte[] image, String mime) {
        try {
            var extraction = reader.read(image, mime);
            if (extraction.isEmpty()) return OcrResponse.empty();
            JsonNode node = extraction.get();
            if (!node.isObject() || node.size() != KEYS.size() || !node.propertyNames().containsAll(KEYS)) return OcrResponse.empty();
            String query = text(node, "performanceQuery", 200);
            PerformanceMatch match = null;
            if (query != null) {
                String normalized = normalize(query);
                if (!normalized.isBlank()) {
                    List<PerformanceMatch> candidates = jdbc.sql("SELECT id,title FROM performance ORDER BY id")
                            .query((rs, n) -> {
                                String title = rs.getString("title");
                                return new PerformanceMatch(rs.getLong("id"), title, matchScore(query, title));
                            })
                            .list().stream().filter(p -> p.score() >= 0.65)
                            .sorted(Comparator.comparingDouble(PerformanceMatch::score).reversed()).toList();
                    // 지역만 다른 같은 공연처럼 동점에 가까운 후보가 둘이면 임의로 고르지 않는다.
                    if (!candidates.isEmpty() && (candidates.size() == 1
                            || candidates.get(0).score() - candidates.get(1).score() >= 0.05)) {
                        match = candidates.get(0);
                    }
                }
            }
            // 좌석과 회차는 선택된 공연에 종속된다. 카탈로그 공연을 특정하지 못한 값을
            // 보존하면 사용자가 전혀 다른 공연을 검색해 선택해도 그 티켓의 좌석이 적용된다.
            // LIST-OCR-004 계약대로 공연 매칭 실패는 전체 판독 실패로 취급한다.
            if (match == null) return OcrResponse.empty();
            String seatType = text(node, "seatType", 20);
            if (seatType != null && !Set.of("RESERVED", "STANDING").contains(seatType)) return OcrResponse.empty();
            String date = text(node, "sessionStartsAt", 50);
            OffsetDateTime starts = date == null ? null : Kst.at(OffsetDateTime.parse(date).toInstant());
            String grade = text(node, "seatGrade", 30);
            // 쉼표가 든 구역은 등록 자체가 거부된다(LIST-REG-004). 판독값으로 채워 두면 판매자가
            // 적지도 않은 값 때문에 422를 받으므로 여기서 못 읽은 것으로 친다 — 이 서비스가 확신
            // 없는 값을 null로 두는 것과 같은 처리이고, 구역은 선택 항목이라 비어도 등록된다.
            String zone = text(node, "zone", 30);
            if (zone != null && zone.contains(",")) zone = null;
            Integer floor = integer(node, "floor"), row = integer(node, "rowNo"), face = integer(node, "faceValue");
            List<Integer> seats = numbers(node, "seatNumbers"), entry = numbers(node, "entryNo");
            if (face != null && face <= 0) return OcrResponse.empty();
            boolean reserved = "RESERVED".equals(seatType), standing = "STANDING".equals(seatType);
            return new OcrResponse(match == null ? null : match.id(), match == null ? null : match.title(), starts, seatType,
                    seatType == null ? null : grade, reserved ? floor : null, reserved ? zone : null,
                    reserved ? row : null, reserved ? seats : null, standing ? entry : null, face);
        } catch (RuntimeException e) {
            return OcrResponse.empty();
        }
    }

    private static String text(JsonNode node, String key, int max) {
        JsonNode value = node.get(key);
        if (value.isNull()) return null;
        if (!value.isString() || value.asString().isBlank() || value.asString().length() > max) throw new IllegalArgumentException();
        return value.asString();
    }

    private static Integer integer(JsonNode node, String key) {
        JsonNode value = node.get(key);
        if (value.isNull()) return null;
        if (!value.isIntegralNumber() || !value.canConvertToInt()) throw new IllegalArgumentException();
        return value.asInt();
    }

    private static List<Integer> numbers(JsonNode node, String key) {
        JsonNode value = node.get(key);
        if (value.isNull()) return null;
        if (!value.isArray() || value.size() > 100) throw new IllegalArgumentException();
        List<Integer> result = new ArrayList<>();
        for (JsonNode number : value) {
            if (!number.isIntegralNumber() || !number.canConvertToInt()) throw new IllegalArgumentException();
            result.add(number.asInt());
        }
        return List.copyOf(result);
    }

    private static String normalize(String value) {
        return Normalizer.normalize(value, Normalizer.Form.NFKC).toLowerCase(java.util.Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", "");
    }

    /**
     * 티켓에는 "뮤지컬" 같은 장르 표기가 붙고, 카탈로그에는 "[대전]" 같은 지역 표기가
     * 붙는 경우가 많다. 전체 문자열 편집거리만 비교하면 같은 공연도 매칭에서 탈락하므로
     * 카탈로그 제목의 괄호 수식어를 뺀 핵심 제목이 OCR 문구에 포함되는지도 함께 본다.
     */
    static double matchScore(String query, String title) {
        String normalizedQuery = normalize(query);
        String normalizedTitle = normalize(title);
        double similarity = score(normalizedQuery, normalizedTitle);
        if (normalizedQuery.contains(normalizedTitle) || normalizedTitle.contains(normalizedQuery)) {
            similarity = Math.max(similarity, 0.98);
        }
        String coreTitle = normalize(title.replaceAll("[\\[（(].*?[\\]）)]", " "));
        if (coreTitle.length() >= 3 && normalizedQuery.contains(coreTitle)) {
            similarity = Math.max(similarity, 0.9);
        }
        return similarity;
    }

    static double score(String left, String right) {
        if (left.equals(right)) return 1;
        if (right.isEmpty()) return 0;
        int[] previous = new int[right.length() + 1];
        for (int j = 0; j < previous.length; j++) previous[j] = j;
        for (int i = 1; i <= left.length(); i++) {
            int[] next = new int[right.length() + 1]; next[0] = i;
            for (int j = 1; j <= right.length(); j++) next[j] = Math.min(Math.min(next[j - 1] + 1, previous[j] + 1),
                    previous[j - 1] + (left.charAt(i - 1) == right.charAt(j - 1) ? 0 : 1));
            previous = next;
        }
        return 1.0 - (double) previous[right.length()] / Math.max(left.length(), right.length());
    }

    private record PerformanceMatch(long id, String title, double score) { }
}
