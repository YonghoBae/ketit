package com.getit.listing;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** OFFER-OFFER-005 최소 제안 단가 계산. 극값에서 넘치지 않는지 본다. */
class ListingContextReaderTest {

    @ParameterizedTest
    @CsvSource({
            "132000, 14000",   // 13,200을 올림 → 14,000
            "100000, 10000",   // 정확히 나눠지면 그대로
            "10000, 1000",
            "9999, 1000",      // 1,000원 미만도 최소 1,000원
            "1, 1000",
            "0, 0",
            "2147483647, 214749000",  // Integer.MAX_VALUE — ceil(214748.36)=214749. 덧셈이 int에서 넘치면 음수가 된다
            "2147480000, 214748000",  // MAX_VALUE - 3,647: 올림 경계 바로 아래
            "2147470001, 214748000",  // 10,000 경계 직후
            "2147470000, 214747000"   // 10,000 경계 정확히
    })
    void minOfferedPriceRoundsUpToThousandWithoutOverflow(int faceValue, int expected) {
        assertThat(ListingContextReader.minOfferedPrice(faceValue)).isEqualTo(expected);
    }

    @Test
    void minOfferedPriceIsNeverNegativeNearIntegerMax() {
        for (int face = Integer.MAX_VALUE; face > Integer.MAX_VALUE - 20_000; face--) {
            assertThat(ListingContextReader.minOfferedPrice(face)).isPositive();
        }
    }
}
