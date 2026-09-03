package com.getit.chat;

import java.net.URI;
import java.net.http.*;
import java.util.concurrent.*;

/** 실제 HTTP 업그레이드/STOMP 프레임을 사용하여 인터셉터만 모킹한 테스트의 빈틈을 막는다. */
final class RawStompClient implements AutoCloseable, WebSocket.Listener {
    final BlockingQueue<String> frames = new LinkedBlockingQueue<>();
    final CompletableFuture<Integer> closed = new CompletableFuture<>();
    private final StringBuilder partial = new StringBuilder();
    private final HttpClient client = HttpClient.newHttpClient();
    private WebSocket socket;

    RawStompClient(int port) throws Exception {
        socket = client.newWebSocketBuilder().subprotocols("v12.stomp")
                .buildAsync(URI.create("ws://localhost:" + port + "/ws-chat"), this).get(10, TimeUnit.SECONDS);
    }

    void send(String frame) { socket.sendText(frame + "\0", true).join(); }
    void connect(String token) {
        send("CONNECT\naccept-version:1.2\nhost:localhost\n"
                + (token == null ? "" : "Authorization:Bearer " + token + "\n") + "\n");
    }
    String await(String prefix) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (System.nanoTime() < deadline) {
            String frame = frames.poll(1, TimeUnit.SECONDS);
            if (frame != null && frame.startsWith(prefix)) { return frame; }
        }
        throw new AssertionError("STOMP " + prefix + " 프레임을 받지 못했습니다.");
    }
    @Override public void onOpen(WebSocket webSocket) { webSocket.request(1); }
    @Override public CompletionStage<?> onText(WebSocket ws, CharSequence data, boolean last) {
        partial.append(data);
        if (last) {
            String text = partial.toString();
            partial.setLength(0);
            for (String frame : text.split("\0")) {
                if (!frame.isBlank()) { frames.add(frame.stripLeading()); }
            }
        }
        ws.request(1);
        return null;
    }
    @Override public CompletionStage<?> onClose(WebSocket ws, int status, String reason) {
        closed.complete(status);
        return null;
    }
    @Override public void onError(WebSocket ws, Throwable error) { closed.completeExceptionally(error); }
    @Override public void close() {
        socket.abort();
        client.close();
    }
}
