package com.getit.performance.sync;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;

class SeatGradePriceParserTest {

    private final SeatGradePriceParser parser = new SeatGradePriceParser();

    @Test
    void parsesEveryGradeAndKrwAmount() {
        SeatGradePriceParser.Result result = parser.parse("VIP석 150,000원, R석: 120,000원");

        assertThat(result.parsed()).isTrue();
        assertThat(result.prices()).isEqualTo(Map.of("VIP석", 150_000, "R석", 120_000));
    }

    @Test
    void failsWithoutKeepingPartialResult() {
        SeatGradePriceParser.Result result = parser.parse("VIP석 150,000원, 전석무료");

        assertThat(result.parsed()).isFalse();
        assertThat(result.prices()).isEmpty();
    }

    @Test
    void failsWhenSameGradeHasDifferentPrices() {
        SeatGradePriceParser.Result result = parser.parse("R석 100,000원, R석 90,000원");

        assertThat(result.parsed()).isFalse();
        assertThat(result.prices()).isEmpty();
    }

    @Test
    void blankGuidanceIsExplicitParseFailure() {
        assertThat(parser.parse(null)).isEqualTo(SeatGradePriceParser.Result.failed());
        assertThat(parser.parse(" ")).isEqualTo(SeatGradePriceParser.Result.failed());
    }
}
