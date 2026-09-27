package com.getit.search;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * OpenAI Embeddings API 규격의 임베딩 호출. 줄거리({@code PERF-SYNOP-003})와 챗봇 요청 문장
 * ({@code SRCH-BOT-022})이 같은 모델을 써야 비교가 성립한다.
 *
 * <p>키는 검색 챗봇과 같은 GMS 키다. 없으면 호출하지 않고 null을 돌려준다 — 주제 검색은 해석하지
 * 못한 것으로 물러나고(`SRCH-BOT-024`), 임베딩 작업은 다음 실행을 기다린다. 원문은 기록하지 않는다.
 */
@Component
public class OpenAiEmbeddingClient {
    private final ObjectMapper mapper;
    private final String apiKey;
    private final URI endpoint;
    private final String model;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
            .followRedirects(HttpClient.Redirect.NEVER).build();

    /**
     * 기본 모델이 large인 근거: 예매 상위 줄거리 99건·질문 12개에서 상위 5개 작품 적중이
     * small 30%, large 58%였다(docs/verification/kopis-synopsis-2026-09-25.md §5).
     */
    public OpenAiEmbeddingClient(
            ObjectMapper mapper,
            @Value("${getit.search.openai.api-key:}") String apiKey,
            @Value("${getit.search.openai.embedding-url:https://gms.ssafy.io/gmsapi/api.openai.com/v1/embeddings}") String url,
            @Value("${getit.search.openai.embedding-model:text-embedding-3-large}") String model) {
        this.mapper = mapper;
        this.apiKey = apiKey;
        this.endpoint = URI.create(url);
        this.model = model;
    }

    String model() {
        return model;
    }

    /** 실패·시간 초과면 null이다. 재시도하지 않는다. */
    float[] embed(String text, Duration limit) {
        if (apiKey == null || apiKey.isBlank() || limit.isNegative() || limit.isZero()) return null;
        CompletableFuture<HttpResponse<String>> pending = null;
        try {
            HttpRequest request = HttpRequest.newBuilder(endpoint).timeout(limit)
                    .header("Authorization", "Bearer " + apiKey).header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(Map.of("model", model, "input", text))))
                    .build();
            pending = http.sendAsync(request, HttpResponse.BodyHandlers.ofString());
            HttpResponse<String> response = pending.get(limit.toMillis(), TimeUnit.MILLISECONDS);
            if (response.statusCode() < 200 || response.statusCode() >= 300) return null;
            JsonNode values = mapper.readTree(response.body()).path("data").path(0).path("embedding");
            if (!values.isArray() || values.isEmpty()) return null;
            float[] vector = new float[values.size()];
            for (int i = 0; i < vector.length; i++) vector[i] = (float) values.get(i).asDouble();
            return vector;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } catch (Exception e) {
            return null;
        } finally {
            if (pending != null && !pending.isDone()) pending.cancel(true);
        }
    }

    /** {@code performance.synopsis_embedding}의 저장 형식 — float32 little-endian(ERD §3.2). */
    static byte[] toBytes(float[] vector) {
        ByteBuffer buffer = ByteBuffer.allocate(vector.length * Float.BYTES).order(ByteOrder.LITTLE_ENDIAN);
        for (float v : vector) buffer.putFloat(v);
        return buffer.array();
    }

    static float[] fromBytes(byte[] bytes) {
        ByteBuffer buffer = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        float[] vector = new float[bytes.length / Float.BYTES];
        for (int i = 0; i < vector.length; i++) vector[i] = buffer.getFloat();
        return vector;
    }
}
