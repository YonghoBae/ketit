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
                    match = jdbc.sql("SELECT id,title FROM performance ORDER BY id")
                            .query((rs, n) -> new PerformanceMatch(rs.getLong("id"), rs.getString("title"), score(normalized, normalize(rs.getString("title")))))
                            .list().stream().filter(p -> p.score() >= 0.65)
                            .max(Comparator.comparingDouble(PerformanceMatch::score)).orElse(null);
                }
            }
            String seatType = text(node, "seatType", 20);
            if (seatType != null && !Set.of("RESERVED", "STANDING").contains(seatType)) return OcrResponse.empty();
            String date = text(node, "sessionStartsAt", 50);
            OffsetDateTime starts = date == null ? null : Kst.at(OffsetDateTime.parse(date).toInstant());
            String grade = text(node, "seatGrade", 30);
            String zone = text(node, "zone", 30);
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
