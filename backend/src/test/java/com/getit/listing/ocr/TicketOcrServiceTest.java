package com.getit.listing.ocr;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class TicketOcrServiceTest {
    @Test
    void matchesCoreTitleAcrossTicketGenreAndCatalogRegionLabels() {
        assertThat(TicketOcrService.matchScore(
                "뮤지컬 인사이드 미 OCR 테스트용 티켓", "인사이드 미 [대전]"))
                .isGreaterThanOrEqualTo(0.9);
    }

    @Test
    void doesNotTreatAnUnrelatedPerformanceAsAMatch() {
        assertThat(TicketOcrService.matchScore(
                "존재하지 않는 특별 공연", "인사이드 미 [대전]"))
                .isLessThan(0.65);
    }
}
