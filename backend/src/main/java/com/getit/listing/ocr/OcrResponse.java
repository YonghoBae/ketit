package com.getit.listing.ocr;

import java.time.OffsetDateTime;
import java.util.List;

/** LIST-OCR-002: 등록 값이 아닌 확인 가능한 제안이며 quantity는 포함하지 않는다. */
public record OcrResponse(Long performanceId, String performanceTitle, OffsetDateTime sessionStartsAt,
        String seatType, String seatGrade, Integer floor, String zone, Integer rowNo,
        List<Integer> seatNumbers, List<Integer> entryNo, Integer faceValue) {
    public static OcrResponse empty() {
        return new OcrResponse(null, null, null, null, null, null, null, null, null, null, null);
    }
}
