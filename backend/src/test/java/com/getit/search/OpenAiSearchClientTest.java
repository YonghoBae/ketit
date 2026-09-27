package com.getit.search;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** SRCH-BOT-002·004~006·010·017: 모델 호출 계약을 로컬 HTTP 서버로 검증한다. 실제 모델은 부르지 않는다. */
class OpenAiSearchClientTest {

    private static final String SLOTS = """
            {"performanceQuery":"아이유","dateFrom":"2026-09-12","dateTo":"2026-09-13","time":null,
             "seatTypes":["RESERVED"],"seatGrades":["VIP"],"floors":[1],"zones":[],"maxFrontNumber":null,
             "quantity":2,"adjacentOnly":true,"deliveryMethods":[],"genres":[],"keyword":null,"themeQuery":null,"maxUnitPrice":null,"viewerAge":null,"sort":"PRICE_ASC",
             "unsupportedExpressions":["좋은 자리"]}
            """;

    private final JsonMapper mapper = JsonMapper.builder().build();
    private final AtomicInteger calls = new AtomicInteger();
    private final AtomicReference<JsonNode> lastRequest = new AtomicReference<>();
    private HttpServer server;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private OpenAiSearchClient client(Duration timeout) {
        return new OpenAiSearchClient(mapper, "test-only",
                URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/responses"), "test-model",
                HttpClient.newBuilder().connectTimeout(timeout).build(), timeout);
    }

    private void respondWith(String text) {
        respond(exchange -> {
            byte[] body = mapper.writeValueAsBytes(Map.of("status", "completed", "output", List.of(Map.of(
                    "type", "message", "content", List.of(Map.of("type", "output_text", "text", text))))));
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
        });
    }

    private interface Handler {
        void handle(HttpExchange exchange) throws IOException;
    }

    private void respond(Handler handler) {
        server.createContext("/responses", exchange -> {
            calls.incrementAndGet();
            lastRequest.set(mapper.readTree(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)));
            handler.handle(exchange);
            exchange.close();
        });
    }

    @Test
    void callsOnceWithStrictSchemaAndSeoulClockAndParsesSlots() {
        respondWith(SLOTS);
        Instant now = Instant.parse("2026-09-10T12:00:00Z");

        OpenAiSearchClient.Result result = client(Duration.ofSeconds(1)).interpret("이번 주말 아이유 VIP 1층 연석 2장", now);

        assertThat(result.failure()).isNull();
        assertThat(result.slots().performanceQuery()).isEqualTo("아이유");
        assertThat(result.slots().quantity()).isEqualTo(2);
        assertThat(result.slots().adjacentOnly()).isTrue();
        assertThat(result.slots().unsupportedExpressions()).containsExactly("좋은 자리");
        assertThat(calls.get()).isEqualTo(1);
        JsonNode sent = lastRequest.get();
        // 모델은 설정으로 바뀐다. 여기서는 설정값이 그대로 실리는지만 본다.
        assertThat(sent.path("model").asString()).isEqualTo("test-model");
        assertThat(sent.path("store").asBoolean()).isFalse();
        assertThat(sent.at("/text/format/strict").asBoolean()).isTrue();
        assertThat(sent.at("/text/format/schema/additionalProperties").asBoolean()).isFalse();
        assertThat(sent.at("/text/format/schema/required").size()).isEqualTo(19);
        assertThat(sent.path("instructions").asString()).contains("2026-09-10T21:00:00+09:00");
        assertThat(sent.at("/input/0/content").asString()).isEqualTo("이번 주말 아이유 VIP 1층 연석 2장");
        assertThat(sent.has("tools")).isFalse();
    }

    @Test
    void identifierFieldsAndForbiddenEnumsAreSchemaViolations() {
        respondWith(SLOTS.replace("\"keyword\":null", "\"keyword\":null,\"performanceId\":17"));
        assertThat(client(Duration.ofSeconds(1)).interpret("아이유", Instant.now()).failure()).isEqualTo("MODEL_SCHEMA_VIOLATION");

        server.removeContext("/responses");
        respondWith(SLOTS.replace("PRICE_ASC", "PRICE_DESC"));
        assertThat(client(Duration.ofSeconds(1)).interpret("아이유", Instant.now()).failure()).isEqualTo("MODEL_SCHEMA_VIOLATION");

        server.removeContext("/responses");
        respondWith(SLOTS.replace("\"dateTo\":\"2026-09-13\"", "\"dateTo\":\"2026-09-11\""));
        assertThat(client(Duration.ofSeconds(1)).interpret("아이유", Instant.now()).failure()).isEqualTo("MODEL_SCHEMA_VIOLATION");
    }

    @Test
    void providerErrorIsReportedWithoutRetry() {
        respond(exchange -> exchange.sendResponseHeaders(500, -1));

        assertThat(client(Duration.ofSeconds(1)).interpret("아이유", Instant.now()).failure()).isEqualTo("MODEL_API_ERROR");
        assertThat(calls.get()).isEqualTo(1);
    }

    @Test
    void timeoutCutsTheCallAndNeverRetries() {
        respond(exchange -> {
            try {
                Thread.sleep(1500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            exchange.sendResponseHeaders(200, -1);
        });

        assertThat(client(Duration.ofMillis(300)).interpret("아이유", Instant.now()).failure()).isEqualTo("MODEL_TIMEOUT");
        assertThat(calls.get()).isEqualTo(1);
    }

    @Test
    void missingKeyNeverCallsTheModel() {
        respondWith(SLOTS);
        OpenAiSearchClient client = new OpenAiSearchClient(mapper, " ",
                URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/responses"), "test-model",
                HttpClient.newHttpClient(), Duration.ofSeconds(1));

        assertThat(client.interpret("아이유", Instant.now()).failure()).isEqualTo("MODEL_API_ERROR");
        assertThat(calls.get()).isZero();
    }

    /** SRCH-BOT-022: 재정렬이 고른 후보는 근거 구절이 후보 설명에 글자 그대로 있어야 남는다. */
    @Test
    void rankKeepsOnlyPicksWhoseEvidenceIsQuotedFromTheCandidate() {
        respondWith("""
                {"picks":[{"id":1,"evidence":"신분을 속이고 사랑에"},{"id":0,"evidence":"애절한 사랑"},{"id":2,"evidence":"트롯"}]}
                """);
        List<Integer> order = client(Duration.ofSeconds(1)).rank("애절한 사랑", List.of(
                "택시안에서 (연극): 웃음과 감동!", "지젤 (무용): 알브레히트는 신분을 속이고  사랑에 빠진다",
                "무명전설 콘서트 (대중음악): 트롯 사내들의 서열전쟁"), Duration.ofSeconds(1));

        assertThat(order).containsExactly(1, 2);
    }

    /** SRCH-BOT-010: 주는 월요일에 시작한다. 일요일의 '이번 주말'은 오늘 하루이고 '다음 주'는 다음 월~일이다. */
    @Test
    void relativeDatesStartWeeksOnMonday() {
        assertThat(OpenAiSearchClient.relativeDates(java.time.Instant.parse("2026-09-27T06:00:00Z")))
                .contains("오늘 2026-09-27(일)", "이번 주 2026-09-27~2026-09-27", "이번 주말 2026-09-27~2026-09-27",
                        "다음 주 2026-09-28~2026-10-04", "다음 주말 2026-10-03~2026-10-04", "다음 달 2026-10-01~2026-10-31");
        assertThat(OpenAiSearchClient.relativeDates(java.time.Instant.parse("2026-09-10T12:00:00Z")))
                .contains("오늘 2026-09-10(목)", "이번 주말 2026-09-12~2026-09-13", "다음 주 2026-09-14~2026-09-20",
                        "다음 주말 2026-09-19~2026-09-20", "이번 달 2026-09-10~2026-09-30");
    }
}
