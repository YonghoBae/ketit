package com.getit.performance;

import com.getit.performance.dto.SeatZoneResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 판매등록 화면이 공식 구역 목록을 읽는 공개 경로다. */
@RestController
@RequestMapping("/api/performances")
public class PerformanceSeatZoneController {

    private final PerformanceSeatZoneService seatZoneService;

    public PerformanceSeatZoneController(PerformanceSeatZoneService seatZoneService) {
        this.seatZoneService = seatZoneService;
    }

    @GetMapping("/{performanceId}/seat-zones")
    public SeatZoneResponse get(@PathVariable long performanceId) {
        return seatZoneService.get(performanceId);
    }
}
