package com.getit.chat;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.io.IOException;
import java.nio.file.*;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Component
public class ChatImageStorage {
    private static final Logger log = LoggerFactory.getLogger(ChatImageStorage.class);
    static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    private final Path root;

    public ChatImageStorage(@Value("${app.chat.image-dir:./data/chat-images}") String directory) {
        this.root = Path.of(directory).toAbsolutePath().normalize();
    }

    /** 저장 루트. 보관 파기 테스트가 실제 저장 위치에 파일을 두기 위해 쓴다. */
    Path root() {
        return root;
    }

    record ValidatedImage(byte[] bytes, String originalName, String mimeType, String extension) { }

    List<ValidatedImage> validate(List<MultipartFile> files) {
        if (files == null || files.isEmpty() || files.size() > 5) {
            throw ChatErrors.image("IMAGE_COUNT_EXCEEDED", "이미지는 1~5장이어야 합니다.");
        }
        List<ValidatedImage> result = new ArrayList<>();
        for (MultipartFile file : files) {
            if (file.getSize() > MAX_IMAGE_BYTES) {
                throw ChatErrors.image("IMAGE_TOO_LARGE", "이미지는 장당 5MB 이하여야 합니다.");
            }
            byte[] bytes;
            try (var input = file.getInputStream()) {
                bytes = input.readNBytes(MAX_IMAGE_BYTES + 1);
            } catch (IOException e) {
                throw ChatErrors.malformed();
            }
            if (bytes.length > MAX_IMAGE_BYTES) {
                throw ChatErrors.image("IMAGE_TOO_LARGE", "이미지는 장당 5MB 이하여야 합니다.");
            }
            String mime;
            String extension;
            if (bytes.length >= 3 && (bytes[0] & 255) == 255 && (bytes[1] & 255) == 216 && (bytes[2] & 255) == 255) {
                mime = "image/jpeg";
                extension = "jpg";
            } else if (bytes.length >= 8 && bytes[0] == (byte) 137 && bytes[1] == 80 && bytes[2] == 78
                    && bytes[3] == 71 && bytes[4] == 13 && bytes[5] == 10 && bytes[6] == 26 && bytes[7] == 10) {
                mime = "image/png";
                extension = "png";
            } else {
                throw ChatErrors.image("IMAGE_TYPE_NOT_ALLOWED", "JPEG 또는 PNG 이미지만 허용합니다.");
            }
            String name = file.getOriginalFilename();
            name = name == null ? "image." + extension : name.replace('\\', '/');
            name = name.substring(name.lastIndexOf('/') + 1);
            if (name.isBlank() || name.length() > 255 || name.chars().anyMatch(Character::isISOControl)) {
                throw ChatErrors.invalid("images", "유효한 파일명이 필요합니다.");
            }
            result.add(new ValidatedImage(bytes, name, mime, extension));
        }
        return List.copyOf(result);
    }

    String store(long roomId, long messageId, int index, ValidatedImage image) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            throw new IllegalStateException("이미지 저장에는 트랜잭션이 필요합니다.");
        }
        String relative = roomId + "/" + messageId + "-" + index + "." + image.extension();
        Path path = resolve(relative);
        try {
            Files.createDirectories(path.getParent());
            // 기존 파일을 덮어쓰지 않는다. 이번 요청에서 생성한 파일만 롤백 시 삭제한다.
            Files.createFile(path);
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    try {
                        Files.deleteIfExists(path);
                    } catch (IOException e) {
                        log.error("채팅 이미지 롤백 정리 실패: messageId={}, index={}", messageId, index);
                    }
                }
            }
        });
        try {
            Files.write(path, image.bytes(), StandardOpenOption.WRITE);
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
        return path.toString();
    }

    /**
     * 파기한 메시지의 이미지 파일을 커밋 뒤에 지운다(OFFER-CHAT-011). 롤백되면 행이 살아 있으므로 파일도 둔다.
     * 저장 경로 밖을 가리키는 값은 건드리지 않는다. 지우지 못한 파일은 로그만 남긴다 — 행은 이미 없다.
     */
    void deleteAfterCommit(List<String> filePaths) {
        if (filePaths.isEmpty()) return;
        List<Path> paths = new ArrayList<>();
        for (String filePath : filePaths) {
            Path path = root.resolve(filePath).normalize();
            if (path.startsWith(root) && !path.equals(root)) paths.add(path);
            else log.error("채팅 이미지 경로가 저장소 밖이라 지우지 않음: {}", filePath);
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                for (Path path : paths) {
                    try {
                        Files.deleteIfExists(path);
                    } catch (IOException e) {
                        log.error("파기한 채팅 이미지 파일 삭제 실패: {}", path, e);
                    }
                }
            }
        });
    }

    Resource resource(String relative) {
        Path path = resolve(relative);
        if (!Files.isRegularFile(path)) {
            throw ApiException.of(ErrorCode.NOT_FOUND);
        }
        return new FileSystemResource(path);
    }

    private Path resolve(String relative) {
        Path path = root.resolve(relative).normalize();
        if (!path.startsWith(root) || path.equals(root)) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
        return path;
    }
}
