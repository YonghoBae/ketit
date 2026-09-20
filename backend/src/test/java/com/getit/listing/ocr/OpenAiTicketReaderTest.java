package com.getit.listing.ocr;

import static org.assertj.core.api.Assertions.assertThat;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class OpenAiTicketReaderTest {
    @Test
    void sendsImageAndStrictSchemaWithoutStoringResponse() throws Exception {
        var mapper = JsonMapper.builder().build();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var calls = new AtomicInteger();
        server.createContext("/responses", exchange -> {
            calls.incrementAndGet();
            var body = mapper.readTree(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            assertThat(body.path("store").asBoolean()).isFalse();
            assertThat(body.at("/text/format/strict").asBoolean()).isTrue();
            assertThat(body.at("/input/0/content/0/image_url").asString()).startsWith("data:image/png;base64,");
            // 모델이 주입된 값이어야 한다. 예전에는 이 자리에 이 환경에 없는 모델이 박혀 있어서
            // 호출 자체가 성립하지 않았다(gpt-5.6-luna).
            assertThat(body.path("model").asString()).isEqualTo("test-model");
            byte[] response = mapper.writeValueAsBytes(Map.of("status", "completed", "output", List.of(Map.of("type", "message", "content", List.of(Map.of("type", "output_text", "text", "{\"performanceQuery\":null}"))))));
            exchange.sendResponseHeaders(200, response.length); exchange.getResponseBody().write(response); exchange.close();
        });
        server.start();
        try {
            var reader = new OpenAiTicketReader(mapper, "test-only", URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/responses"), "test-model", Duration.ofSeconds(1));
            assertThat(reader.read(new byte[]{1,2}, "image/png")).isPresent();
            assertThat(calls.get()).isEqualTo(1);
        } finally { server.stop(0); }
    }

    @Test
    void providerErrorAndTimeoutAreEmptyWithoutRetry() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var calls = new AtomicInteger();
        server.createContext("/responses", exchange -> { calls.incrementAndGet(); exchange.sendResponseHeaders(500, -1); exchange.close(); });
        server.start();
        try {
            var reader = new OpenAiTicketReader(JsonMapper.builder().build(), "test-only", URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/responses"), "test-model", Duration.ofMillis(500));
            assertThat(reader.read(new byte[0], "image/png")).isEmpty();
            assertThat(calls.get()).isEqualTo(1);
        } finally { server.stop(0); }
    }
}
