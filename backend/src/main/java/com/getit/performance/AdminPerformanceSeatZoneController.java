package com.getit.performance;

import com.getit.performance.dto.ReplaceSeatZonesRequest;
import com.getit.performance.dto.SeatZoneResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** /api/admin/** 보안 규칙이 ADMIN 역할을 검사한다. */
@RestController
@RequestMapping("/api/admin/performances")
public class AdminPerformanceSeatZoneController {

    private final PerformanceSeatZoneService seatZoneService;

    public AdminPerformanceSeatZoneController(PerformanceSeatZoneService seatZoneService) {
        this.seatZoneService = seatZoneService;
    }

    @GetMapping("/{performanceId}/seat-zones")
    public SeatZoneResponse get(@PathVariable long performanceId) {
        return seatZoneService.get(performanceId);
    }

    @PutMapping("/{performanceId}/seat-zones")
    public SeatZoneResponse replace(@PathVariable long performanceId,
            @RequestBody ReplaceSeatZonesRequest request) {
        return seatZoneService.replace(performanceId, request.zones());
    }
}
