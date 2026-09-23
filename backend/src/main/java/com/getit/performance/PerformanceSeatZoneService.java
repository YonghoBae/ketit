package com.getit.performance;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.performance.dto.SeatZoneResponse;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PerformanceSeatZoneService {

    private static final int MAX_ZONES = 100;
    private static final int MAX_NAME_LENGTH = 30;

    private final PerformanceRepository performanceRepository;
    private final PerformanceSeatZoneRepository seatZoneRepository;

    public PerformanceSeatZoneService(PerformanceRepository performanceRepository,
            PerformanceSeatZoneRepository seatZoneRepository) {
        this.performanceRepository = performanceRepository;
        this.seatZoneRepository = seatZoneRepository;
    }

    @Transactional(readOnly = true)
    public SeatZoneResponse get(long performanceId) {
        requirePerformance(performanceId);
        return new SeatZoneResponse(performanceId, seatZoneRepository.findNames(performanceId));
    }

    @Transactional
    public SeatZoneResponse replace(long performanceId, List<String> rawZones) {
        requirePerformance(performanceId);
        List<String> zones = normalize(rawZones);
        seatZoneRepository.replace(performanceId, zones);
        return new SeatZoneResponse(performanceId, zones);
    }

    private void requirePerformance(long performanceId) {
        if (!performanceRepository.existsById(performanceId)) {
            throw PerformanceErrors.performanceNotFound();
        }
    }

    private List<String> normalize(List<String> rawZones) {
        List<FieldErrorItem> errors = new ArrayList<>();
        if (rawZones == null) {
            errors.add(new FieldErrorItem("zones", "REQUIRED", "구역 목록을 입력해 주세요."));
        } else if (rawZones.size() > MAX_ZONES) {
            errors.add(new FieldErrorItem("zones", "TOO_MANY", "구역은 100개까지 등록할 수 있어요."));
        }
        if (!errors.isEmpty()) throw ApiException.validation(errors);

        LinkedHashSet<String> unique = new LinkedHashSet<>();
        for (String raw : rawZones) {
            String name = raw == null ? "" : raw.trim();
            if (name.isEmpty()) errors.add(new FieldErrorItem("zones", "BLANK", "빈 구역명은 등록할 수 없어요."));
            else if (name.length() > MAX_NAME_LENGTH) errors.add(new FieldErrorItem("zones", "TOO_LONG", "구역명은 30자까지 입력할 수 있어요."));
            else if (name.contains(",")) errors.add(new FieldErrorItem("zones", "COMMA", "구역명에는 쉼표를 쓸 수 없어요."));
            else if (!unique.add(name)) errors.add(new FieldErrorItem("zones", "DUPLICATE", "같은 구역명을 중복 등록할 수 없어요."));
        }
        if (!errors.isEmpty()) throw ApiException.validation(errors);
        return List.copyOf(unique);
    }
}
