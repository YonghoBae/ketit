package com.getit.chat;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.getit.common.error.ApiException;
import jakarta.servlet.FilterChain;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.*;
import org.springframework.web.servlet.HandlerExceptionResolver;

class ChatValidationTest {
    @TempDir java.nio.file.Path root;

    @Test
    void allowsFiveImagesAtExactlyFiveMegabytesAndSanitizesFilename() {
        byte[] bytes = new byte[ChatImageStorage.MAX_IMAGE_BYTES];
        bytes[0] = (byte) 255;
        bytes[1] = (byte) 216;
        bytes[2] = (byte) 255;
        var file = new MockMultipartFile("images","../image.fake","text/plain",bytes);
        var files = new ChatImageStorage(root.toString()).validate(List.of(file,file,file,file,file));
        assertThat(files).hasSize(5).allSatisfy(image -> {
            assertThat(image.originalName()).isEqualTo("image.fake");
            assertThat(image.mimeType()).isEqualTo("image/jpeg");
            assertThat(image.bytes()).hasSize(ChatImageStorage.MAX_IMAGE_BYTES);
        });
    }

    @Test
    void jsonLimitRejectsChunkedOrKnownLengthAndPreservesSmallBody() throws Exception {
        var errors = mock(HandlerExceptionResolver.class);
        var filter = new ChatRequestSizeFilter(errors);
        var chain = mock(FilterChain.class);
        for (boolean chunked : List.of(false,true)) {
            byte[] body = new byte[(int) ChatMultipartResolver.MAX_REQUEST_BYTES + 1];
            MockHttpServletRequest request = chunked ? new MockHttpServletRequest() {
                @Override public long getContentLengthLong() { return -1; }
            } : new MockHttpServletRequest();
            request.setMethod("POST");
            request.setRequestURI("/api/chat-rooms/1/messages");
            request.setContentType("application/json");
            request.setContent(body);
            var response = new MockHttpServletResponse();
            filter.doFilter(request,response,chain);
            verify(errors).resolveException(eq(request),eq(response),isNull(),
                    argThat(error -> error instanceof ApiException api && api.status().value() == 413));
        }
        verifyNoInteractions(chain);
        var request = new MockHttpServletRequest("POST","/api/chat-rooms/1/messages");
        request.setContentType("application/json");
        byte[] json = "{\"type\":\"TEXT\",\"text\":\"ok\"}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        request.setContent(json);
        filter.doFilter(request,new MockHttpServletResponse(),(req,res) ->
                assertThat(req.getInputStream().readAllBytes()).isEqualTo(json));
    }

    @Test
    void cursorRejectsInvalidShapeAndScope() {
        var codec = new ChatCursorCodec();
        var position = new ChatCursorCodec.Position(java.time.Instant.parse("2026-09-03T00:00:00Z"),1,2);
        String cursor = codec.encode("messages:1:2:DESC",position);
        assertThat(codec.decode(cursor,"messages:1:2:DESC")).isEqualTo(position);
        for (String value : List.of("bad",cursor,"")) {
            assertThatThrownBy(() -> codec.decode(value,"messages:1:3:DESC"))
                    .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.status().value()).isEqualTo(400));
        }
    }
}
