package com.getit.performance;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.getit.performance.image.PosterImageService;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class PosterImagePrewarmerTest {

    @Test
    void preparesEachDistinctHeroPosterAtCommonDisplayWidths() {
        LastcallRepository lastcall = mock(LastcallRepository.class);
        PosterImageService images = mock(PosterImageService.class);
        when(lastcall.findSessions(
                org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.isNull(),
                org.mockito.ArgumentMatchers.isNull(),
                org.mockito.ArgumentMatchers.isNull(),
                org.mockito.ArgumentMatchers.eq(32)))
                .thenReturn(List.of(
                        row(1, "https://www.kopis.or.kr/upload/one.jpg"),
                        row(2, "https://www.kopis.or.kr/upload/one.jpg"),
                        row(3, "https://www.kopis.or.kr/upload/two.jpg"),
                        row(4, null)));

        new PosterImagePrewarmer(lastcall, images).prewarmHomeHero();

        verify(images).prewarm("https://www.kopis.or.kr/upload/one.jpg", 320, 480, 640);
        verify(images).prewarm("https://www.kopis.or.kr/upload/two.jpg", 320, 480, 640);
    }

    private LastcallRepository.SessionRow row(long id, String posterUrl) {
        return new LastcallRepository.SessionRow(
                id, id, Instant.parse("2099-09-23T10:00:00Z"), "공연", "뮤지컬", "공연장", posterUrl);
    }
}
