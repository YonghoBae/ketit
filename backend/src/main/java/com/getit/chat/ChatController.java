package com.getit.chat;

import com.getit.chat.dto.ChatResponses.*;
import com.getit.common.page.CursorPage;
import com.getit.common.security.CurrentUserProvider;
import com.getit.common.web.QueryParameters;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Set;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;
import tools.jackson.databind.JsonNode;

@RestController
@Tag(name = "주문 채팅", description = "주문 생성 시 열린 방의 참여자 전용 API")
public class ChatController {
    private final ChatService service;
    private final CurrentUserProvider users;
    public ChatController(ChatService service, CurrentUserProvider users) { this.service = service; this.users = users; }

    @GetMapping("/api/chat-rooms")
    @Operation(summary = "내 채팅방 목록")
    public CursorPage<RoomItem> rooms(@RequestParam(required = false) String role,
            @RequestParam(defaultValue = "false") boolean hidden,
            @RequestParam(required = false) String cursor, @RequestParam(required = false) String limit,
            HttpServletRequest request) {
        QueryParameters.requireOnly(request, "role", "hidden", "cursor", "limit");
        return service.rooms(users.requireUserId(), role, hidden, cursor, limit);
    }

    @GetMapping("/api/chat-rooms/{roomId}")
    @Operation(summary = "채팅방 상세")
    public RoomDetail detail(@PathVariable long roomId, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        return service.detail(roomId, users.requireUserId());
    }

    @DeleteMapping("/api/chat-rooms/{roomId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "채팅방 삭제", description = "거래가 끝난 방을 요청자 목록에서 뺍니다. 상대 목록과 메시지 원본은 남고 "
            + "방 상세·메시지 조회도 계속 됩니다. 양쪽이 모두 삭제한 지 30일이 지나면 파기됩니다(OFFER-CHAT-011). 재전송해도 결과가 같습니다.")
    public void hide(@PathVariable long roomId, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        service.hide(roomId, users.requireUserId());
    }

    @PostMapping("/api/chat-rooms/{roomId}/restore")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "숨긴 채팅방 복원", description = "요청자의 채팅 목록에 방을 다시 표시합니다.")
    public void restore(@PathVariable long roomId, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        service.restore(roomId, users.requireUserId());
    }

    @GetMapping("/api/chat-rooms/{roomId}/messages")
    @Operation(summary = "메시지 목록 및 재연결 복구")
    public CursorPage<Message> messages(@PathVariable long roomId,
            @RequestParam(required = false) String afterMessageId, @RequestParam(required = false) String cursor,
            @RequestParam(required = false) String limit, HttpServletRequest request) {
        QueryParameters.requireOnly(request, "afterMessageId", "cursor", "limit");
        return service.messages(roomId, users.requireUserId(), afterMessageId, cursor, limit);
    }

    @PostMapping(value = "/api/chat-rooms/{roomId}/messages", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "텍스트 메시지 전송", description = "예: {\"type\":\"TEXT\",\"text\":\"안녕하세요\"}")
    public Message text(@PathVariable long roomId, @RequestBody JsonNode payload, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        return service.send(roomId, users.requireUserId(), payload, false, List.of());
    }

    @PostMapping(value = "/api/chat-rooms/{roomId}/messages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "이미지 메시지 전송", description = "payload: application/json {\"type\":\"IMAGE\"}, images: JPEG/PNG 1~5장")
    public Message image(@PathVariable long roomId, @RequestPart JsonNode payload,
            @RequestPart(required = false) List<MultipartFile> images, MultipartHttpServletRequest request) {
        QueryParameters.requireOnly(request, "payload");
        if (!Set.of("payload", "images").containsAll(request.getMultiFileMap().keySet())
                || request.getFiles("payload").size() > 1) {
            throw ChatErrors.malformed();
        }
        return service.send(roomId, users.requireUserId(), payload, true, images);
    }

    @PostMapping("/api/chat-rooms/{roomId}/read")
    @Operation(summary = "읽음 위치 갱신", description = "예: {\"lastReadMessageId\":1}. 이전 위치보다 큰 값만 반영합니다.")
    public Read read(@PathVariable long roomId, @RequestBody JsonNode payload, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        return service.read(roomId, users.requireUserId(), payload);
    }

    @GetMapping("/api/chat-images/{imageId}")
    @Operation(summary = "참여자 전용 이미지 원본 조회")
    public ResponseEntity<Resource> download(@PathVariable long imageId, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        var image = service.image(imageId, users.requireUserId());
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(image.mimeType()))
                .contentLength(image.size()).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
                .header("X-Content-Type-Options", "nosniff").body(image.resource());
    }
}
