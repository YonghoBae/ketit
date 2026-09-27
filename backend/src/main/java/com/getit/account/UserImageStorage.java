package com.getit.account;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Iterator;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/**
 * 프로필 사진 파일 저장소({@code ACC-PROF-006}).
 *
 * <p><b>{@code ChatImageStorage}를 재사용하지 않는다.</b> 그쪽은 방·메시지·인덱스로 경로를
 * 만들고 한 번에 5장까지 다루는 채팅 전용이다. 여기 경로는 키 하나뿐이어야 회원 번호가
 * 주소에 들어가지 않는다.
 *
 * <p>저장물은 항상 256×256 JPEG 한 장이다. 화면에서 아바타가 차지하는 크기가 40~96px이라
 * 5MB 원본을 그대로 내려보낼 값이 없고, 원본을 버리면 얼굴 원본을 쌓아 두는 부담도 없다.
 */
@Component
public class UserImageStorage {

    private static final Logger log = LoggerFactory.getLogger(UserImageStorage.class);

    static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    /** 헤더에서 읽은 폭×높이 상한. 5MB는 바이트 상한일 뿐이라 압축 폭탄을 막지 못한다. */
    static final long MAX_PIXELS = 50_000_000L;
    static final int SIZE = 256;
    /** ACC-PROF-006 저장 규격: 256×256 JPEG 품질 0.85. */
    static final float JPEG_QUALITY = 0.85f;

    private final Path root;
    private final long maxPixels;

    @Autowired
    public UserImageStorage(@Value("${app.user.image-dir:./data/user-images}") String directory) {
        this(directory, MAX_PIXELS);
    }

    /** 픽셀 상한을 주입받는 생성자. 운영값은 위 생성자로 고정되고, 이쪽은 테스트가 작은 이미지로 한도를 확인할 때 쓴다. */
    UserImageStorage(String directory, long maxPixels) {
        this.root = Path.of(directory).toAbsolutePath().normalize();
        this.maxPixels = maxPixels;
    }

    /**
     * 검증·변환 후 {@code <root>/<key>.jpg}에 쓴다. 이미 있으면 덮어쓴다.
     *
     * <p>활성 트랜잭션이 있으면 커밋 여부를 지켜본다. 호출자는 대개 DB에 {@code profile_image_key}를
     * 반영하는 트랜잭션 안에서 이 메서드를 부르는데, 파일 쓰기가 그 트랜잭션 커밋보다 먼저 끝나므로
     * 트랜잭션이 롤백되면 방금 쓴 파일도 지워야 한다({@code ChatImageStorage.store}와 같은 모양).
     * 트랜잭션이 없는 호출(단위 테스트 등)에서는 아무 것도 등록하지 않는다 — 지울 롤백이 없다.
     */
    public void store(String key, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw tooLarge();
        }
        byte[] bytes;
        try (var input = file.getInputStream()) {
            bytes = input.readNBytes(MAX_IMAGE_BYTES + 1);
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        if (bytes.length > MAX_IMAGE_BYTES) {
            throw tooLarge();
        }
        if (!isJpeg(bytes) && !isPng(bytes)) {
            throw typeNotAllowed();
        }
        requirePixelsWithinLimit(bytes);

        BufferedImage source;
        try {
            source = ImageIO.read(new ByteArrayInputStream(bytes));
        } catch (IOException e) {
            throw typeNotAllowed();
        }
        // ImageIO.read는 디코드 실패 시 예외가 아니라 null을 돌려준다.
        if (source == null) {
            throw typeNotAllowed();
        }

        Path path = resolve(key);
        try {
            Files.createDirectories(path.getParent());
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        if (status != STATUS_COMMITTED) {
                            try {
                                Files.deleteIfExists(path);
                            } catch (IOException e) {
                                log.error("프로필 사진 롤백 정리 실패: key={}", key);
                            }
                        }
                    }
                });
            }
            Files.write(path, toSquareJpeg(source));
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
    }

    public Resource read(String key) {
        Path path = resolve(key);
        if (!Files.isRegularFile(path)) {
            throw ApiException.of(ErrorCode.NOT_FOUND);
        }
        return new FileSystemResource(path);
    }

    /**
     * 파일을 지운다. 실패해도 예외를 던지지 않는다 — 삭제의 정본은 {@code profile_image_key}이고
     * 파일이 남아도 어떤 회원에도 붙어 있지 않으면 조회가 404다({@code ACC-PROF-006}).
     */
    public void deleteQuietly(String key) {
        if (key == null) {
            return;
        }
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException | ApiException e) {
            log.warn("프로필 사진 파일 정리 실패: key={}", key);
        }
    }

    private byte[] toSquareJpeg(BufferedImage source) throws IOException {
        int edge = Math.min(source.getWidth(), source.getHeight());
        int x = (source.getWidth() - edge) / 2;
        int y = (source.getHeight() - edge) / 2;
        BufferedImage cropped = source.getSubimage(x, y, edge, edge);

        // TYPE_INT_RGB에 흰 배경을 먼저 깐다. 알파가 있는 PNG를 그대로 JPEG로 쓰면 투명부가 검게 나온다.
        BufferedImage canvas = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = canvas.createGraphics();
        graphics.setColor(Color.WHITE);
        graphics.fillRect(0, 0, SIZE, SIZE);
        graphics.setRenderingHint(
                RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        graphics.drawImage(cropped, 0, 0, SIZE, SIZE, null);
        graphics.dispose();

        return encodeJpeg(canvas, JPEG_QUALITY);
    }

    /**
     * JPEG 품질 0.85로 인코딩한다. {@code ImageIO.write(image, "jpg", out)}은 JDK 기본 라이터의
     * 기본 품질(대략 0.75)을 쓰고 우리가 그 값을 제어할 수 없으므로, 라이터를 직접 얻어
     * {@link ImageWriteParam}에 압축률을 명시한다.
     */
    static byte[] encodeJpeg(BufferedImage image, float quality) throws IOException {
        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName("jpeg");
        if (!writers.hasNext()) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
        ImageWriter writer = writers.next();
        try {
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(quality);

            var out = new java.io.ByteArrayOutputStream();
            try (ImageOutputStream imageOut = ImageIO.createImageOutputStream(out)) {
                writer.setOutput(imageOut);
                writer.write(null, new IIOImage(image, null, null), param);
            }
            return out.toByteArray();
        } finally {
            writer.dispose();
        }
    }

    /** 디코드하기 전에 헤더의 폭·높이만 읽는다. 여기서 막지 않으면 업로드 한 번으로 메모리가 흔들린다. */
    private void requirePixelsWithinLimit(byte[] bytes) {
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw typeNotAllowed();
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(input);
                long pixels = (long) reader.getWidth(0) * reader.getHeight(0);
                if (pixels > maxPixels) {
                    throw tooLarge();
                }
            } finally {
                reader.dispose();
            }
        } catch (IOException e) {
            throw typeNotAllowed();
        }
    }

    private static boolean isJpeg(byte[] b) {
        return b.length >= 3 && (b[0] & 255) == 255 && (b[1] & 255) == 216 && (b[2] & 255) == 255;
    }

    private static boolean isPng(byte[] b) {
        return b.length >= 8 && b[0] == (byte) 137 && b[1] == 80 && b[2] == 78 && b[3] == 71
                && b[4] == 13 && b[5] == 10 && b[6] == 26 && b[7] == 10;
    }

    private static ApiException tooLarge() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_ENTITY, "IMAGE_TOO_LARGE",
                "이미지는 5MB 이하, 5천만 픽셀 이하여야 합니다.");
    }

    private static ApiException typeNotAllowed() {
        return ApiException.of(HttpStatus.UNPROCESSABLE_ENTITY, "IMAGE_TYPE_NOT_ALLOWED",
                "JPEG 또는 PNG 이미지만 허용합니다.");
    }

    /** 키가 URL에서 오므로 경로 봉쇄가 필수다. */
    private Path resolve(String key) {
        Path path = root.resolve(key + ".jpg").normalize();
        if (!path.startsWith(root) || path.equals(root)) {
            throw ApiException.of(ErrorCode.NOT_FOUND);
        }
        return path;
    }
}
