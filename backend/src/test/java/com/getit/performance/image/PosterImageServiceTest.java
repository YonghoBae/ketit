package com.getit.performance.image;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import org.junit.jupiter.api.Test;

class PosterImageServiceTest {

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
}
