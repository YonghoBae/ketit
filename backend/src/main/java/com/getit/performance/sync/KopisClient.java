package com.getit.performance.sync;

import java.time.LocalDate;
import java.util.List;

public interface KopisClient {

    Page getPerformances(LocalDate startsOn, LocalDate endsOn, int page, int rows);

    Detail getPerformance(String kopisId);

    Integer getSeatScale(String facilityId);

    record Page(List<String> kopisIds, boolean hasNext) {
        public Page {
            kopisIds = List.copyOf(kopisIds);
        }
    }

    record Detail(
            String kopisId,
            String title,
            LocalDate startsOn,
            LocalDate endsOn,
            String genre,
            String posterUrl,
            String venueName,
            String facilityId,
            String priceGuidance,
            String castNames,
            Integer minAgeMonths) {
    }
}
