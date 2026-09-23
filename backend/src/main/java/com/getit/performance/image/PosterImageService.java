package com.getit.performance.image;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** 외부 원본 포스터를 화면 크기에 맞게 변환하고 디스크에 캐시한다. */
@Service
public class PosterImageService {
    private static final Logger log = LoggerFactory.getLogger(PosterImageService.class);
    private static final Set<Integer> WIDTHS = Set.of(96, 160, 240, 320, 480, 640, 960);
    private static final long MAX_PIXELS = 50_000_000L;
    private final PosterImageProperties properties;
    private final Path root;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();
    private final ConcurrentHashMap<String, Object> locks = new ConcurrentHashMap<>();

    public PosterImageService(PosterImageProperties properties) {
        this.properties = properties;
        this.root = Path.of(properties.cacheDir()).toAbsolutePath().normalize();
    }

    public CachedPoster read(String source, int width, String format) {
        URI uri = validateUri(source);
        if (!WIDTHS.contains(width)) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST, "지원하는 이미지 폭이 아닙니다.");
        }
        String normalizedFormat = switch (format.toLowerCase()) {
            case "webp" -> "webp";
            case "jpeg", "jpg" -> "jpg";
            default -> throw ApiException.of(ErrorCode.MALFORMED_REQUEST, "지원하는 이미지 형식이 아닙니다.");
        };
        String key = sha256(uri.toASCIIString() + "|" + width + "|" + normalizedFormat);
        Path target = root.resolve(key.substring(0, 2)).resolve(key + "." + normalizedFormat);
        if (!Files.isRegularFile(target)) {
            Object lock = locks.computeIfAbsent("variant:" + key, ignored -> new Object());
            try {
                synchronized (lock) {
                    if (!Files.isRegularFile(target)) create(uri, width, normalizedFormat, target);
                }
            } finally {
                locks.remove("variant:" + key, lock);
            }
        }
        return new CachedPoster(new FileSystemResource(target), normalizedFormat, '"' + key + '"');
    }

    /** 배너 후보를 사용자 요청 전에 준비한다. 한 장 실패가 나머지 캐시 준비를 막지 않는다. */
    public void prewarm(String source, int... widths) {
        for (int width : widths) {
            try {
                read(source, width, "webp");
            } catch (RuntimeException e) {
                log.warn("포스터 썸네일 사전 생성 실패: width={}, source={}", width, source, e);
            }
        }
    }

    private void create(URI uri, int width, String format, Path target) {
        byte[] source = readSource(uri);
        BufferedImage image;
        try {
            image = ImageIO.read(new ByteArrayInputStream(source));
        } catch (IOException e) {
            throw unavailable();
        }
        if (image == null || image.getWidth() <= 0 || image.getHeight() <= 0
                || (long) image.getWidth() * image.getHeight() > MAX_PIXELS) {
            throw unavailable();
        }
        int targetWidth = Math.min(width, image.getWidth());
        int targetHeight = Math.max(1, Math.round((float) image.getHeight() * targetWidth / image.getWidth()));
        BufferedImage resized = new BufferedImage(targetWidth, targetHeight, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = resized.createGraphics();
        graphics.setColor(Color.WHITE);
        graphics.fillRect(0, 0, targetWidth, targetHeight);
        graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        graphics.drawImage(image, 0, 0, targetWidth, targetHeight, null);
        graphics.dispose();

        try {
            byte[] encoded = encode(resized, format);
            Files.createDirectories(target.getParent());
            Path temporary = Files.createTempFile(target.getParent(), "poster-", ".tmp");
            Files.write(temporary, encoded);
            try {
                Files.move(temporary, target, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException atomicMoveUnsupported) {
                Files.move(temporary, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
    }

    /** 폭별 변환이 동시에 시작돼도 큰 원본은 URL당 한 번만 받고 디스크에서 공유한다. */
    private byte[] readSource(URI uri) {
        String sourceKey = sha256(uri.toASCIIString());
        Path sourcePath = root.resolve("original").resolve(sourceKey.substring(0, 2)).resolve(sourceKey + ".img");
        if (!Files.isRegularFile(sourcePath)) {
            Object lock = locks.computeIfAbsent("source:" + sourceKey, ignored -> new Object());
            try {
                synchronized (lock) {
                    if (!Files.isRegularFile(sourcePath)) storeSource(sourcePath, download(uri));
                }
            } finally {
                locks.remove("source:" + sourceKey, lock);
            }
        }
        try {
            return Files.readAllBytes(sourcePath);
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
    }

    private void storeSource(Path target, byte[] bytes) {
        try {
            Files.createDirectories(target.getParent());
            Path temporary = Files.createTempFile(target.getParent(), "source-", ".tmp");
            Files.write(temporary, bytes);
            try {
                Files.move(temporary, target, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException atomicMoveUnsupported) {
                Files.move(temporary, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        }
    }

    private byte[] download(URI uri) {
        HttpRequest request = HttpRequest.newBuilder(downloadUri(uri))
                .timeout(Duration.ofSeconds(12))
                .header("Accept", "image/avif,image/webp,image/gif,image/jpeg,image/png,*/*;q=0.8")
                .header("User-Agent", "KETIT-Poster-Proxy/1.0")
                .GET().build();
        try {
            HttpResponse<InputStream> response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream body = response.body()) {
                if (response.statusCode() < 200 || response.statusCode() >= 300) throw unavailable();
                byte[] bytes = body.readNBytes(properties.maxSourceBytes() + 1);
                if (bytes.length == 0 || bytes.length > properties.maxSourceBytes()) throw unavailable();
                return bytes;
            }
        } catch (IOException e) {
            throw unavailable();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        }
    }

    /**
     * KOPIS 이미지 서버의 TLS 연결은 일부 배포 JVM에서 인증서 체인 검증에 실패한다.
     * 사용자가 입력한 임의 호스트가 아니라 사전에 허용한 KOPIS 호스트에 한해서만
     * 내부 다운로드를 HTTP로 전환한다. 외부에 노출되는 API와 브라우저 URL은 계속 HTTPS다.
     */
    static URI downloadUri(URI source) {
        String host = source.getHost();
        if ("https".equalsIgnoreCase(source.getScheme()) && host != null
                && ("www.kopis.or.kr".equalsIgnoreCase(host) || "kopis.or.kr".equalsIgnoreCase(host))) {
            try {
                return new URI("http", source.getUserInfo(), host, -1,
                        source.getPath(), source.getQuery(), source.getFragment());
            } catch (java.net.URISyntaxException e) {
                throw new IllegalArgumentException("KOPIS 포스터 주소를 변환할 수 없습니다.", e);
            }
        }
        return source;
    }

    private URI validateUri(String source) {
        try {
            URI uri = URI.create(source);
            String host = uri.getHost();
            if (!("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                    || host == null || !properties.allowedHosts().contains(host.toLowerCase())
                    || uri.getUserInfo() != null || uri.getPort() != -1) {
                throw ApiException.of(ErrorCode.MALFORMED_REQUEST, "허용되지 않은 포스터 주소입니다.");
            }
            return uri;
        } catch (IllegalArgumentException e) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST, "포스터 주소 형식을 확인해 주세요.");
        }
    }

    private static byte[] encode(BufferedImage image, String format) throws IOException {
        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName(format);
        if (!writers.hasNext()) throw ApiException.of(ErrorCode.INTERNAL_ERROR);
        ImageWriter writer = writers.next();
        try {
            ImageWriteParam param = writer.getDefaultWriteParam();
            if (param.canWriteCompressed()) {
                param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                param.setCompressionQuality("webp".equals(format) ? 0.78f : 0.82f);
            }
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (ImageOutputStream output = ImageIO.createImageOutputStream(bytes)) {
                writer.setOutput(output);
                writer.write(null, new IIOImage(image, null, null), param);
            }
            return bytes.toByteArray();
        } finally {
            writer.dispose();
        }
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static ApiException unavailable() {
        return ApiException.of(HttpStatus.BAD_GATEWAY, "POSTER_SOURCE_UNAVAILABLE", "포스터 원본을 불러올 수 없습니다.");
    }

    public record CachedPoster(Resource resource, String format, String etag) {
        public String contentType() { return "webp".equals(format) ? "image/webp" : "image/jpeg"; }
    }
}
