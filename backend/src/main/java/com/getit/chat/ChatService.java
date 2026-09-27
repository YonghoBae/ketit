package com.getit.chat;

import com.getit.chat.dto.ChatResponses.*;
import com.getit.common.error.ApiException;
import com.getit.common.error.ClientRequestMessages;
import com.getit.common.error.ErrorCode;
import com.getit.common.page.CursorPage;
import com.getit.common.time.Kst;
import com.getit.contract.NotificationService;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.JsonNode;

@Service
@Transactional(readOnly = true, isolation = Isolation.READ_COMMITTED)
public class ChatService {
    /** 주문이 종결된 상태. 이 방들만 목록에서 감출 수 있다(ERD §3.10 order.status). */
    private static final Set<String> CLOSED_ORDER_STATUSES = Set.of("CONFIRMED", "CANCELLED", "REFUNDED");

    private final ChatRoomRepository rooms;
    private final ChatMessageRepository messages;
    private final ChatMessageImageRepository images;
    private final ChatQueryRepository queries;
    private final ChatCursorCodec cursors;
    private final ChatImageStorage storage;
    private final ChatEventPublisher events;
    private final NotificationService notifications;
    private final ChatRoomPresenceRegistry presence;

    public ChatService(ChatRoomRepository rooms, ChatMessageRepository messages,
                       ChatMessageImageRepository images, ChatQueryRepository queries,
                       ChatCursorCodec cursors, ChatImageStorage storage, ChatEventPublisher events,
                       NotificationService notifications, ChatRoomPresenceRegistry presence) {
        this.rooms = rooms;
        this.messages = messages;
        this.images = images;
        this.queries = queries;
        this.cursors = cursors;
        this.storage = storage;
        this.events = events;
        this.notifications = notifications;
        this.presence = presence;
    }

    public void requireMember(long roomId, long userId) { queries.require(roomId).requireMember(userId); }

    public CursorPage<RoomItem> rooms(long userId, String role, boolean hidden, String cursor, String rawLimit) {
        if (role != null && !Set.of("BUYER", "SELLER").contains(role)) {
            throw ChatErrors.invalid("role", "BUYER 또는 SELLER여야 합니다.");
        }
        int limit = limit(rawLimit);
        String scope = "rooms:" + userId + ":" + (role == null ? "ALL" : role) + ":" + (hidden ? "HIDDEN" : "VISIBLE");
        var rows = queries.rooms(userId, role, hidden, cursors.decode(cursor, scope), limit + 1);
        boolean hasNext = rows.size() > limit;
        var page = rows.subList(0, Math.min(limit, rows.size()));
        var items = page.stream().map(row -> {
            var c = row.context();
            String seat = "RESERVED".equals(c.seatType()) ? "지정석" : "스탠딩";
            String title = c.title() + " " + c.quantity() + "매 · " + seat + " " + c.seatGrade();
            LastMessage last = row.messageId() == null ? null : new LastMessage(row.messageId(), row.type(),
                    "IMAGE".equals(row.type()) ? "사진 " + row.imageCount() + "장" : row.text(),
                    Kst.at(row.messageTime()));
            return new RoomItem(c.roomId(), c.listingId(), c.title(), title, c.nickname(userId), c.imageUrl(userId),
                    c.isBuyer(userId) ? c.sellerScore() : c.buyerScore(), c.role(userId), c.orderId(),
                    row.unreadCount(), canHide(c), last);
        }).toList();
        return new CursorPage<>(items, hasNext ? cursors.encode(scope, page.getLast().position()) : null, hasNext);
    }

    public RoomDetail detail(long roomId, long userId) {
        var c = queries.require(roomId);
        c.requireMember(userId);
        return new RoomDetail(roomId, c.listingId(), c.listingType(), c.listingStatus(), c.unitPrice(),
                c.faceValue(), c.quantity(), c.buyerId(), c.sellerId(), c.nickname(userId), c.imageUrl(userId),
                c.role(userId), c.orderId(), unread(roomId, c.read(userId)), c.read(userId), Kst.at(c.createdAt()));
    }

    public CursorPage<Message> messages(long roomId, long userId, String rawAfter, String cursor, String rawLimit) {
        requireMember(roomId, userId);
        Long after = rawAfter == null ? null : positive(rawAfter, "afterMessageId");
        int limit = limit(rawLimit);
        String scope = "messages:" + userId + ":" + roomId + ":" + (after == null ? "DESC" : after);
        var rows = queries.messages(roomId, after, cursors.decode(cursor, scope), limit + 1);
        boolean hasNext = rows.size() > limit;
        var page = rows.subList(0, Math.min(limit, rows.size()));
        Map<Long, List<Image>> attachments = imageMap(page.stream().map(ChatQueryRepository.MessageRow::id).toList());
        var items = page.stream().map(m -> new Message(m.id(), roomId, m.senderId(), m.type(), m.text(),
                attachments.getOrDefault(m.id(), List.of()), Kst.at(m.createdAt()))).toList();
        String next = null;
        if (hasNext) {
            var last = page.getLast();
            next = cursors.encode(scope, new ChatCursorCodec.Position(last.createdAt(), last.id(), roomId));
        }
        return new CursorPage<>(items, next, hasNext);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Message send(long roomId, long userId, JsonNode payload, boolean multipart, List<MultipartFile> files) {
        var context = queries.require(roomId);
        context.requireMember(userId);
        requireFields(payload, Set.of("type", "text"));
        JsonNode typeNode = payload.get("type");
        if (typeNode != null && !typeNode.isTextual() && !typeNode.isNull()) { throw ChatErrors.malformed(); }
        String type = typeNode == null ? null : typeNode.asText();
        if (!"TEXT".equals(type) && !"IMAGE".equals(type)) {
            throw ChatErrors.invalid("type", "TEXT 또는 IMAGE여야 합니다.");
        }
        if (multipart != "IMAGE".equals(type)) { throw ChatErrors.malformed(); }
        String text = null;
        List<ChatImageStorage.ValidatedImage> validated = List.of();
        if ("TEXT".equals(type)) {
            JsonNode value = payload.get("text");
            if (value != null && !value.isTextual() && !value.isNull()) { throw ChatErrors.malformed(); }
            text = value == null || value.isNull() ? null : value.asText();
            if (text == null || text.isBlank() || text.codePointCount(0, text.length()) > 2000) {
                throw ChatErrors.invalid("text", "공백이 아닌 1~2000자의 텍스트가 필요합니다.");
            }
        } else {
            if (payload.has("text")) { throw ChatErrors.invalid("text", "IMAGE에는 text를 보내지 않습니다."); }
            validated = storage.validate(files);
        }
        // 방 단위로 전송·읽음 갱신을 직렬화한다. 생성 ID와 커밋 순서가 뒤바뀌지 않는다.
        ChatRoom room = rooms.findLockedById(roomId).orElseThrow(ChatErrors::roomNotFound);
        room.restoreForNewMessage();
        ChatMessage message = messages.saveAndFlush(ChatMessage.create(roomId, userId, type, text));
        List<Image> savedImages = new ArrayList<>();
        for (int i = 0; i < validated.size(); i++) {
            var file = validated.get(i);
            String path = storage.store(roomId, message.getId(), i + 1, file);
            savedImages.add(image(images.save(ChatMessageImage.create(message.getId(), path, file))));
        }
        room.advanceRead(room.getBuyerId() == userId, message.getId());
        var response = new Message(message.getId(), roomId, userId, type, text, List.copyOf(savedImages),
                Kst.at(message.getCreatedAt()));
        notifyCounterpart(roomId, context, userId, type, text);
        events.afterCommit(response);
        return response;
    }

    /**
     * 상대가 이 방을 보고 있지 않을 때만 알린다({@code OFFER-CHAT-012}).
     *
     * <p>보고 있는 사람에게는 {@link ChatEventPublisher}가 이미 WebSocket으로 즉시 전달했다
     * ({@code OFFER-CHAT-009}). 거기에 푸시를 더하면 화면에 떠 있는 메시지를 폰이 한 번 더
     * 알리고, 읽고 있는 메시지가 알림함에 안 읽음으로 쌓인다.
     *
     * <p><b>판정은 방 단위다.</b> 앱을 닫았든 다른 방을 보고 있든 홈 화면에 있든 알린다 —
     * 회원 단위로 보면 앱을 켜 두고 다른 방을 보는 동안 온 메시지를 알 수 없다.
     *
     * <p>전송 트랜잭션 안에서 부른다. 맵 조회뿐이라 트랜잭션을 붙잡고 있지 않는다.
     */
    private void notifyCounterpart(long roomId, ChatQueryRepository.Context context, long senderId,
                                   String type, String text) {
        long recipientId = context.isBuyer(senderId) ? context.sellerId() : context.buyerId();
        if (presence.isViewing(roomId, recipientId)) {
            return;
        }
        String body = "IMAGE".equals(type) ? "사진을 보냈어요." : preview(text);
        notifications.notifyChatMessage(recipientId, roomId,
                context.nickname(recipientId) + "님의 새 메시지", body);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Read read(long roomId, long userId, JsonNode payload) {
        requireMember(roomId, userId);
        requireFields(payload, Set.of("lastReadMessageId"));
        JsonNode id = payload.get("lastReadMessageId");
        if (id != null && !id.isNull() && !id.isIntegralNumber()) { throw ChatErrors.malformed(); }
        if (id == null || !id.canConvertToLong() || id.asLong() <= 0) {
            throw ChatErrors.invalid("lastReadMessageId", ClientRequestMessages.ACTION_RELOAD);
        }
        ChatRoom room = rooms.findLockedById(roomId).orElseThrow(ChatErrors::roomNotFound);
        if (!messages.existsByIdAndRoomId(id.asLong(), roomId)) {
            throw ApiException.of(HttpStatus.UNPROCESSABLE_ENTITY, "MESSAGE_NOT_IN_ROOM",
                    "해당 방의 메시지가 아닙니다.");
        }
        boolean buyer = room.getBuyerId() == userId;
        room.advanceRead(buyer, id.asLong());
        long effective = room.lastRead(buyer);
        clearChatNotifications(roomId, userId, effective);
        return new Read(roomId, buyer ? "BUYER" : "SELLER", effective, unread(roomId, effective));
    }

    /**
     * 읽은 데까지의 채팅 알림을 알림함에서도 읽음으로 한다({@code OFFER-CHAT-013}).
     *
     * <p>방을 다 읽었으면 그 방 알림 전부, 아직 안 읽은 메시지가 남았으면 그 첫 메시지보다 먼저
     * 생긴 알림만이다. 뒤처진 읽음 요청이 아직 못 본 메시지의 알림까지 지우지 않게 한다.
     * 같은 트랜잭션이라 읽음 마커가 롤백되면 이것도 되돌아간다.
     */
    private void clearChatNotifications(long roomId, long userId, long lastRead) {
        Instant createdBefore = messages.findFirstByRoomIdAndIdGreaterThanOrderByIdAsc(roomId, lastRead)
                .map(ChatMessage::getCreatedAt).orElse(null);
        notifications.markChatRoomRead(userId, roomId, createdBefore);
    }

    /**
     * 화면의 '삭제'. 지금은 요청자 목록에서만 감추고, 행은 양쪽이 모두 삭제한 지 30일이 지나면
     * {@link ChatRetentionScheduler}가 지운다(OFFER-CHAT-011).
     * 거래가 끝난 방만 감출 수 있다 — 진행 중인 주문의 주소·PIN 전달이 이 방으로 오기 때문이다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void hide(long roomId, long userId) {
        var c = queries.require(roomId);
        c.requireMember(userId);
        if (!canHide(c)) { throw ChatErrors.orderInProgress(); }
        ChatRoom room = rooms.findLockedById(roomId).orElseThrow(ChatErrors::roomNotFound);
        room.hide(c.isBuyer(userId), Instant.now());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void restore(long roomId, long userId) {
        var c = queries.require(roomId);
        c.requireMember(userId);
        ChatRoom room = rooms.findLockedById(roomId).orElseThrow(ChatErrors::roomNotFound);
        room.restore(c.isBuyer(userId));
    }

    public record ImageDownload(Resource resource, String mimeType, int size) { }
    public ImageDownload image(long imageId, long userId) {
        var image = images.findById(imageId).orElseThrow(() -> ApiException.of(ErrorCode.NOT_FOUND));
        var message = messages.findById(image.getMessageId()).orElseThrow(() -> ApiException.of(ErrorCode.NOT_FOUND));
        requireMember(message.getRoomId(), userId);
        return new ImageDownload(storage.resource(image.getFilePath()), image.getMimeType(), image.getSize());
    }

    /** 목록의 `canHide`와 숨김 요청의 409 판정이 갈리지 않도록 한 곳에서만 정한다. */
    private static boolean canHide(ChatQueryRepository.Context c) {
        return CLOSED_ORDER_STATUSES.contains(c.orderStatus());
    }

    private long unread(long roomId, Long marker) {
        return messages.countByRoomIdAndIdGreaterThan(roomId, marker == null ? 0 : marker);
    }
    private Map<Long, List<Image>> imageMap(List<Long> ids) {
        if (ids.isEmpty()) { return Map.of(); }
        return images.findByMessageIdInOrderByIdAsc(ids).stream().collect(Collectors.groupingBy(
                ChatMessageImage::getMessageId, Collectors.mapping(this::image, Collectors.toList())));
    }
    private Image image(ChatMessageImage image) {
        return new Image(image.getId(), "/api/chat-images/" + image.getId(), image.getOriginalName(),
                image.getMimeType(), image.getSize());
    }
    private static void requireFields(JsonNode payload, Set<String> allowed) {
        if (payload == null || !payload.isObject()) { throw ChatErrors.malformed(); }
        if (!allowed.containsAll(payload.propertyNames())) { throw ChatErrors.malformed(); }
    }
    private static int limit(String value) {
        if (value == null) { return 20; }
        long limit = positive(value, "limit");
        if (limit > 100) { throw ChatErrors.invalid("limit", ClientRequestMessages.LIST_RELOAD); }
        return (int) limit;
    }
    private static long positive(String value, String field) {
        try {
            if (!value.matches("[0-9]+")) { throw new NumberFormatException(); }
            long number = Long.parseLong(value);
            if (number < 1) { throw new NumberFormatException(); }
            return number;
        } catch (NumberFormatException e) {
            throw ChatErrors.invalid(field, ClientRequestMessages.LIST_RELOAD);
        }
    }

    private static String preview(String text) {
        int end = text.offsetByCodePoints(0, Math.min(80, text.codePointCount(0, text.length())));
        return text.substring(0, end) + (end < text.length() ? "…" : "");
    }
}
