package com.getit.performance;

import com.getit.performance.dto.PerformanceDetailResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 공연 카탈로그 조회.
 *
 * <p>요청 처리 중 KOPIS를 호출하지 않는다. 마지막 성공 적재 스냅샷만 읽으므로 KOPIS 장애와
 * 무관하게 응답한다({@code PERF-BATCH-001}·{@code PERF-BATCH-002}).
 */
@Service
public class PerformanceService {

    private final PerformanceRepository performanceRepository;
    private final PerformanceSessionRepository performanceSessionRepository;

    public PerformanceService(
            PerformanceRepository performanceRepository,
            PerformanceSessionRepository performanceSessionRepository) {
        this.performanceRepository = performanceRepository;
        this.performanceSessionRepository = performanceSessionRepository;
    }

    /**
     * 공연 한 건의 상세.
     *
     * @throws com.getit.common.error.ApiException 없는 공연이면 404 {@code PERFORMANCE_NOT_FOUND}
     */
    @Transactional(readOnly = true)
    public PerformanceDetailResponse getDetail(Long performanceId) {
        Performance performance = performanceRepository.findById(performanceId)
                .orElseThrow(PerformanceErrors::performanceNotFound);

        long sessionCount = performanceSessionRepository.countByPerformanceId(performanceId);
        return PerformanceDetailResponse.of(performance, sessionCount);
    }
}
