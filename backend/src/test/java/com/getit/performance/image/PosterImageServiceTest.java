package com.getit.performance.image;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Stream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatus;

class PosterImageServiceTest {

    @TempDir Path cache;

    /** 요청받은 주소를 기록하고 {@code body}가 주는 바이트를 돌려준다. 네트워크를 쓰지 않는다. */
    private final List<URI> fetched = new ArrayList<>();

    private PosterImageService service(long maxCacheBytes, Function<URI, byte[]> body) {
        var properties = new PosterImageProperties(cache.toString(), List.of("www.kopis.or.kr", "kopis.or.kr"), 0, maxCacheBytes);
        return new PosterImageService(properties, (uri, maxBytes) -> { fetched.add(uri); return body.apply(uri); });
    }

    private static byte[] png(int width, int height) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), "png", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private List<Path> files() throws IOException {
        try (Stream<Path> walk = Files.walk(cache)) {
            return walk.filter(Files::isRegularFile).toList();
        }
    }

    @Test
    void usesHttpOnlyForKopisImageDownloads() {
        URI source = URI.create("https://www.kopis.or.kr/upload/pfmPoster/poster.png?size=large");

        assertThat(PosterImageService.downloadUri(source).toString())
                .isEqualTo("http://www.kopis.or.kr/upload/pfmPoster/poster.png?size=large");
    }

    @Test
    void keepsOtherAllowedSourcesUnchanged() {
        URI source = URI.create("https://images.example.com/poster.png");

        assertThat(PosterImageService.downloadUri(source)).isEqualTo(source);
    }

    /** DB 값(https·www 없음)과 화면이 보내는 값(http·www)이 같은 파일이면 같은 캐시를 쓴다. */
    @Test
    void sharesOneCacheEntryAcrossKopisSchemeAndHostSpellings() {
        PosterImageService images = service(0, uri -> png(800, 1200));

        var stored = images.read("https://kopis.or.kr/upload/a.png", 320, "jpeg");
        var requested = images.read("http://www.kopis.or.kr/upload/a.png", 320, "jpeg");

        assertThat(requested.etag()).isEqualTo(stored.etag());
        assertThat(fetched).containsExactly(URI.create("http://www.kopis.or.kr/upload/a.png"));
    }

    /** 사전 생성은 화면이 실제로 요청하는 JPEG으로 만든다. 그래야 첫 화면 요청이 원본을 다시 받지 않는다. */
    @Test
    void prewarmedVariantsServeTheScreensJpegRequest() throws IOException {
        PosterImageService images = service(0, uri -> png(800, 1200));

        images.prewarm("https://www.kopis.or.kr/upload/b.png", 320, 480, 640);
        long before = files().size();
        var hit = images.read("http://www.kopis.or.kr/upload/b.png", 640, "jpeg");

        assertThat(hit.contentType()).isEqualTo("image/jpeg");
        assertThat(fetched).hasSize(1);
        assertThat(files()).hasSize((int) before);
    }

    /** 2xx로 온 HTML 오류 페이지는 저장하지 않는다. 저장하면 그 URL은 영원히 502였다. */
    @Test
    void doesNotCacheASourceThatIsNotAnImage() throws IOException {
        List<byte[]> answers = new ArrayList<>(List.of("<html>error</html>".getBytes(StandardCharsets.UTF_8), png(400, 600)));
        PosterImageService images = service(0, uri -> answers.removeFirst());

        assertThatThrownBy(() -> images.read("https://www.kopis.or.kr/upload/c.png", 320, "jpeg"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.status()).isEqualTo(HttpStatus.BAD_GATEWAY));
        assertThat(files()).isEmpty();

        images.read("https://www.kopis.or.kr/upload/c.png", 320, "jpeg");
        assertThat(fetched).hasSize(2);
    }

    /** 이 변경 전에 저장된 깨진 원본은 한 번 실패한 뒤 지워져, 다음 요청이 다시 받는다. */
    @Test
    void dropsABrokenOriginalLeftByAnEarlierVersion() throws IOException {
        PosterImageService images = service(0, uri -> png(400, 600));
        images.read("https://www.kopis.or.kr/upload/d.png", 320, "jpeg");
        Path original;
        try (Stream<Path> walk = Files.walk(cache.resolve("original"))) {
            original = walk.filter(Files::isRegularFile).findFirst().orElseThrow();
        }
        Files.writeString(original, "<html>error</html>");

        assertThatThrownBy(() -> images.read("https://www.kopis.or.kr/upload/d.png", 480, "jpeg"))
                .isInstanceOf(ApiException.class);
        assertThat(original).doesNotExist();

        images.read("https://www.kopis.or.kr/upload/d.png", 480, "jpeg");
        assertThat(fetched).hasSize(2);
    }

    /** 값 부적합은 422이고, 세 칸을 한 번에 알려 준다. 아무것도 내려받지 않는다. */
    @Test
    void rejectsUnsupportedValuesWith422FieldErrors() {
        PosterImageService images = service(0, uri -> png(10, 10));

        assertThatThrownBy(() -> images.read("https://images.example.com/e.png", 100, "png"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.status().value()).isEqualTo(422);
                    assertThat(e.code()).isEqualTo("VALIDATION_FAILED");
                    assertThat(e.fieldErrors()).extracting(FieldErrorItem::field).containsExactly("url", "width", "format");
                });
        assertThat(fetched).isEmpty();
    }

    /** 상한을 넘으면 오래된 파일부터 지워 상한 아래로 돌아온다. 방금 만든 파일은 남는다. */
    @Test
    void evictsTheOldestFilesOnceTheCacheOutgrowsItsLimit() throws IOException {
        byte[] source = png(900, 1300);
        // 원본 한 장 + 변형 한 장이 차지하는 크기를 먼저 재고, 그 두 벌 반을 상한으로 둔다.
        service(0, uri -> source).read("https://www.kopis.or.kr/upload/probe.png", 960, "jpeg");
        long perPoster = files().stream().mapToLong(path -> path.toFile().length()).sum();
        for (Path path : files()) Files.delete(path);
        long limit = perPoster * 5 / 2;
        PosterImageService images = service(limit, uri -> source);

        CachedPosterPaths first = new CachedPosterPaths(images.read("https://www.kopis.or.kr/upload/f1.png", 960, "jpeg"));
        for (int i = 2; i <= 6; i++) images.read("https://www.kopis.or.kr/upload/f" + i + ".png", 960, "jpeg");
        var last = images.read("https://www.kopis.or.kr/upload/f7.png", 960, "jpeg");

        long total = files().stream().mapToLong(path -> path.toFile().length()).sum();
        assertThat(total).isLessThanOrEqualTo(limit);
        assertThat(first.path()).doesNotExist();
        assertThat(last.resource().exists()).isTrue();
    }

    private record CachedPosterPaths(Path path) {
        CachedPosterPaths(PosterImageService.CachedPoster poster) {
            this(pathOf(poster));
        }

        private static Path pathOf(PosterImageService.CachedPoster poster) {
            try {
                return poster.resource().getFile().toPath();
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
        }
    }
}
