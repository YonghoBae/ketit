package com.getit.chat;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import java.io.*;
import java.nio.file.Files;
import java.util.*;
import org.apache.commons.fileupload2.core.*;
import org.apache.commons.fileupload2.jakarta.servlet6.JakartaServletFileUpload;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.multipart.*;
import org.springframework.web.multipart.support.*;
import com.getit.common.error.ApiException;

/**
 * 채팅의 전체 26MB 제한을 스트림에도 적용한다. 다른 영역은 기존 Servlet 40MB 설정을 유지한다.
 * 파싱 버퍼는 요청 동안만 보유하고, 검증이 완료되기 전에는 영구 파일을 만들지 않는다.
 */
@Component("multipartResolver")
class ChatMultipartResolver extends StandardServletMultipartResolver {
    static final long MAX_REQUEST_BYTES = 26L * 1024 * 1024;

    @Override
    public MultipartHttpServletRequest resolveMultipart(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (!path.matches("/api/chat-rooms/[^/]+/messages")) {
            return super.resolveMultipart(request);
        }
        if (request.getQueryString() != null && !request.getQueryString().isEmpty()) {
            throw ChatErrors.malformed();
        }
        var upload = new JakartaServletFileUpload<DiskFileItem, DiskFileItemFactory>();
        upload.setMaxSize(MAX_REQUEST_BYTES);
        var files = new LinkedMultiValueMap<String, MultipartFile>();
        var headers = new HashMap<String, HttpHeaders>();
        try {
            var iterator = upload.getItemIterator(request);
            int count = 0;
            while (iterator.hasNext()) {
                var item = iterator.next();
                // 정상 요청은 payload 1개 + images 최대 5개. 작은 파트 대량 전송도 제한한다.
                if (++count > 7) {
                    throw ChatErrors.image("IMAGE_COUNT_EXCEEDED", "이미지는 1~5장이어야 합니다.");
                }
                byte[] bytes;
                try (var stream = item.getInputStream()) { bytes = stream.readAllBytes(); }
                files.add(item.getFieldName(), new MemoryFile(item.getFieldName(), item.getName(),
                        item.getContentType(), bytes));
                var partHeaders = new HttpHeaders();
                if (item.getContentType() != null) {
                    partHeaders.set(HttpHeaders.CONTENT_TYPE, item.getContentType());
                }
                headers.put(item.getFieldName(), partHeaders);
            }
        } catch (FileUploadSizeException e) {
            throw tooLarge();
        } catch (IOException e) {
            throw ChatErrors.malformed();
        }
        // Servlet 컨테이너가 이미 소비한 multipart 스트림을 getParameterMap에서 다시 파싱하지 않게 한다.
        var parsed = new HttpServletRequestWrapper(request) {
            @Override public Map<String, String[]> getParameterMap() { return Map.of(); }
            @Override public Enumeration<String> getParameterNames() { return Collections.emptyEnumeration(); }
            @Override public String getParameter(String name) { return null; }
            @Override public String[] getParameterValues(String name) { return null; }
        };
        return new DefaultMultipartHttpServletRequest(parsed, files, Map.of(), Map.of()) {
            @Override public HttpHeaders getMultipartHeaders(String name) { return headers.get(name); }
        };
    }

    static ApiException tooLarge() {
        return ApiException.of(HttpStatus.PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE", "요청 본문은 26MB 이하여야 합니다.");
    }

    @Override
    public void cleanupMultipart(MultipartHttpServletRequest request) {
        if (!(request instanceof DefaultMultipartHttpServletRequest)) { super.cleanupMultipart(request); }
    }

    private record MemoryFile(String name, String originalFilename, String contentType, byte[] bytes)
            implements MultipartFile {
        @Override public String getName() { return name; }
        @Override public String getOriginalFilename() { return originalFilename; }
        @Override public String getContentType() { return contentType; }
        @Override public boolean isEmpty() { return bytes.length == 0; }
        @Override public long getSize() { return bytes.length; }
        @Override public byte[] getBytes() { return bytes; }
        @Override public InputStream getInputStream() { return new ByteArrayInputStream(bytes); }
        @Override public void transferTo(File destination) throws IOException { Files.write(destination.toPath(), bytes); }
    }
}
