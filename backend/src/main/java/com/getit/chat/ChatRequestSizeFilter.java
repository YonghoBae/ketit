package com.getit.chat;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

/** JSON 전송에도 전체 26MB 제한을 적용한다. multipart는 ChatMultipartResolver가 스트리밍 제한한다. */
@Component
class ChatRequestSizeFilter extends OncePerRequestFilter {
    private final HandlerExceptionResolver errors;
    ChatRequestSizeFilter(@Qualifier("handlerExceptionResolver") HandlerExceptionResolver errors) { this.errors = errors; }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return !"POST".equals(request.getMethod()) || !path.matches("/api/chat-rooms/[^/]+/messages")
                || request.getContentType() == null
                || !request.getContentType().toLowerCase(java.util.Locale.ROOT).startsWith("application/json");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (request.getContentLengthLong() > ChatMultipartResolver.MAX_REQUEST_BYTES) {
            errors.resolveException(request,response,null,ChatMultipartResolver.tooLarge());
            return;
        }
        byte[] body = request.getInputStream().readNBytes((int) ChatMultipartResolver.MAX_REQUEST_BYTES + 1);
        if (body.length > ChatMultipartResolver.MAX_REQUEST_BYTES) {
            errors.resolveException(request,response,null,ChatMultipartResolver.tooLarge());
            return;
        }
        var wrapped = new HttpServletRequestWrapper(request) {
            @Override public ServletInputStream getInputStream() {
                var input = new ByteArrayInputStream(body);
                return new ServletInputStream() {
                    @Override public int read() { return input.read(); }
                    @Override public int read(byte[] bytes,int offset,int length) { return input.read(bytes,offset,length); }
                    @Override public boolean isFinished() { return input.available() == 0; }
                    @Override public boolean isReady() { return true; }
                    @Override public void setReadListener(ReadListener listener) {
                        throw new UnsupportedOperationException("동기 MVC 요청 전용입니다.");
                    }
                };
            }
            @Override public BufferedReader getReader() {
                return new BufferedReader(new InputStreamReader(getInputStream(),StandardCharsets.UTF_8));
            }
        };
        chain.doFilter(wrapped,response);
    }
}
