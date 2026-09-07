package com.getit.offer;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.security.CurrentUserProvider;
import com.getit.common.web.QueryParameters;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

/** offer-chat-api.md §4의 다섯 엔드포인트. 역제안·수락 취소는 존재하지 않는다(§1.5). */
@RestController
@RequestMapping("/api/price-offers")
@Tag(name = "가격제안", description = "일반매물에 대한 제안·수락·거절·철회. 수락은 매물을 10분 예약합니다")
public class OfferController {
    private final OfferService service;
    private final CurrentUserProvider users;

    public OfferController(OfferService service, CurrentUserProvider users) {
        this.service = service;
        this.users = users;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "가격제안 생성", description = "예: {\"listingId\":5133,\"offeredPrice\":52000}. 장당 단가이며 정가 10% 이상·공개가 미만·1,000원 단위")
    public OfferResponses.Offer create(@RequestBody JsonNode body, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        return service.create(users.requireUserId(), body, Instant.now());
    }

    @GetMapping
    @Operation(summary = "가격제안 목록", description = "role=BUYER|SELLER 필수. 금액 내림차순, 동률은 생성 시각 오름차순")
    @Parameter(name = "role", required = true, description = "BUYER 또는 SELLER")
    @Parameter(name = "listingId", description = "SELLER가 한 매물로 좁힐 때")
    @Parameter(name = "status", description = "콤마 구분 다중 지정")
    public OfferResponses.Page list(@Parameter(hidden = true) @RequestParam Map<String, String> params, HttpServletRequest request) {
        if (request.getParameterMap().values().stream().anyMatch(v -> v.length != 1)) {
            throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        }
        return service.list(users.requireUserId(), params);
    }

    @PostMapping(value = "/{priceOfferId}/accept", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "가격제안 수락", description = "예: {\"listingVersion\":3}. 매물을 그 구매자에게 10분 예약하고 나머지 PENDING을 거절합니다")
    public OfferResponses.Accepted accept(@PathVariable long priceOfferId, @RequestBody JsonNode body, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        return service.accept(users.requireUserId(), priceOfferId, body, Instant.now());
    }

    @PostMapping("/{priceOfferId}/reject")
    @Operation(summary = "가격제안 거절")
    public OfferResponses.Rejected reject(@PathVariable long priceOfferId, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        return service.reject(users.requireUserId(), priceOfferId, Instant.now());
    }

    @PostMapping("/{priceOfferId}/withdraw")
    @Operation(summary = "가격제안 철회", description = "PENDING만 철회할 수 있습니다. 예약은 풀리지 않습니다")
    public OfferResponses.Withdrawn withdraw(@PathVariable long priceOfferId, HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        return service.withdraw(users.requireUserId(), priceOfferId, Instant.now());
    }
}
