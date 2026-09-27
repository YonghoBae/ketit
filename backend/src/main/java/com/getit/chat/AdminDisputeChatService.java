package com.getit.chat;

import com.getit.chat.dto.AdminDisputeChatResponse;
import com.getit.chat.dto.AdminDisputeChatResponse.Image;
import com.getit.chat.dto.AdminDisputeChatResponse.Message;
import com.getit.chat.dto.AdminDisputeChatResponse.Participant;
import com.getit.common.time.Kst;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminDisputeChatService {
    private final ChatQueryRepository queries;
    private final ChatMessageImageRepository images;
    private final ChatCursorCodec cursors;
    private final ChatImageStorage storage;

    public AdminDisputeChatService(ChatQueryRepository queries, ChatMessageImageRepository images,
            ChatCursorCodec cursors, ChatImageStorage storage) {
        this.queries = queries;
        this.images = images;
        this.cursors = cursors;
        this.storage = storage;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public AdminDisputeChatResponse chat(long disputeId, long adminId, String cursor, String rawLimit) {
        var context = queries.requireForDispute(disputeId);
        int limit = limit(rawLimit);
        String scope = "admin-dispute:" + disputeId + ":" + context.roomId();
        var rows = queries.messages(context.roomId(), null, cursors.decode(cursor, scope), limit + 1);
        boolean hasNext = rows.size() > limit;
        var page = rows.subList(0, Math.min(limit, rows.size()));
        Map<Long, List<Image>> attachments = imageMap(disputeId,
                page.stream().map(ChatQueryRepository.MessageRow::id).toList());
        List<Message> messages = page.stream().map(row -> {
            boolean buyer = row.senderId() == context.buyerId();
            return new Message(row.id(), row.senderId(), buyer ? "BUYER" : "SELLER",
                    buyer ? context.buyerNickname() : context.sellerNickname(), row.type(), row.text(),
                    attachments.getOrDefault(row.id(), List.of()), Kst.at(row.createdAt()));
        }).toList();
        String next = null;
        if (hasNext) {
            var last = page.getLast();
            next = cursors.encode(scope,
                    new ChatCursorCodec.Position(last.createdAt(), last.id(), context.roomId()));
        }
        queries.recordAdminView(disputeId, context.roomId(), adminId);
        return new AdminDisputeChatResponse(disputeId, context.roomId(), context.orderId(),
                new Participant(context.buyerId(), context.buyerNickname()),
                new Participant(context.sellerId(), context.sellerNickname()),
                messages, next, hasNext);
    }

    @Transactional(readOnly = true)
    public ImageDownload image(long disputeId, long imageId) {
        if (!queries.imageBelongsToDispute(disputeId, imageId)) {
            throw ChatErrors.disputeChatNotFound();
        }
        var image = images.findById(imageId).orElseThrow(ChatErrors::disputeChatNotFound);
        return new ImageDownload(storage.resource(image.getFilePath()), image.getMimeType(), image.getSize());
    }

    private Map<Long, List<Image>> imageMap(long disputeId, List<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return images.findByMessageIdInOrderByIdAsc(ids).stream().collect(Collectors.groupingBy(
                ChatMessageImage::getMessageId,
                Collectors.mapping(image -> new Image(image.getId(),
                        "/api/admin/disputes/" + disputeId + "/chat-images/" + image.getId(),
                        image.getOriginalName(), image.getMimeType(), image.getSize()), Collectors.toList())));
    }

    private static int limit(String value) {
        if (value == null) {
            return 50;
        }
        try {
            int limit = Integer.parseInt(value);
            if (limit < 1 || limit > 100) {
                throw new NumberFormatException();
            }
            return limit;
        } catch (NumberFormatException e) {
            throw ChatErrors.invalid("limit", "1~100 사이의 정수여야 합니다.");
        }
    }

    public record ImageDownload(Resource resource, String mimeType, int size) { }
}
