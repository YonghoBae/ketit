package com.getit.performance.sync;

import com.getit.performance.Performance;
import com.getit.performance.PerformanceRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PerformanceUpsertService {

    private final PerformanceRepository performanceRepository;
    private final SeatGradePriceParser priceParser;

    public PerformanceUpsertService(
            PerformanceRepository performanceRepository,
            SeatGradePriceParser priceParser) {
        this.performanceRepository = performanceRepository;
        this.priceParser = priceParser;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Outcome upsert(KopisClient.Detail detail, Integer seatScale, Instant syncedAt) {
        validate(detail);
        SeatGradePriceParser.Result prices = priceParser.parse(detail.priceGuidance());
        return performanceRepository.findByKopisId(detail.kopisId())
                .map(existing -> {
                    existing.applySync(
                            detail.title(),
                            detail.genre(),
                            detail.venueName(),
                            detail.posterUrl(),
                            detail.startsOn(),
                            detail.endsOn(),
                            seatScale,
                            prices.parsed(),
                            prices.prices(),
                            detail.castNames(),
                            detail.minAgeMonths(),
                            syncedAt);
                    return Outcome.UPDATED;
                })
                .orElseGet(() -> {
                    performanceRepository.save(Performance.create(
                            detail.kopisId(),
                            detail.title(),
                            detail.genre(),
                            detail.venueName(),
                            detail.posterUrl(),
                            detail.startsOn(),
                            detail.endsOn(),
                            seatScale,
                            prices.parsed(),
                            prices.prices(),
                            detail.castNames(),
                            detail.minAgeMonths(),
                            syncedAt));
                    return Outcome.CREATED;
                });
    }

    /** 갱신 패스가 다시 읽을 공연을 오래된 것부터 상한만큼 돌려준다({@code PERF-BATCH-011}). */
    @Transactional(readOnly = true)
    public List<String> refreshTargets(LocalDate runDate, LocalDate horizon, int limit) {
        return performanceRepository.findRefreshTargets(
                runDate, horizon, PageRequest.of(0, limit));
    }

    /** 이미 카탈로그에 있는 식별자만 골라낸다({@code PERF-BATCH-010}). */
    @Transactional(readOnly = true)
    public Set<String> knownKopisIds(Collection<String> kopisIds) {
        if (kopisIds.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(performanceRepository.findKnownKopisIds(kopisIds));
    }

    private void validate(KopisClient.Detail detail) {
        if (detail.kopisId() == null
                || detail.kopisId().isBlank()
                || detail.title() == null
                || detail.title().isBlank()
                || detail.startsOn() == null
                || detail.endsOn() == null) {
            throw new KopisException(
                    SyncFailureReason.REQUIRED_FIELD_MISSING,
                    "공연 적재 필수 필드가 누락되었습니다.");
        }
        if (detail.endsOn().isBefore(detail.startsOn())) {
            throw new KopisException(
                    SyncFailureReason.MALFORMED_RESPONSE,
                    "공연 종료일이 시작일보다 빠릅니다.");
        }
    }

    public enum Outcome {
        CREATED,
        UPDATED
    }
}
