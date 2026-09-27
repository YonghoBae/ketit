package com.getit.listing;

import com.getit.listing.dto.CreateListingRequest;
import com.getit.listing.dto.ListingResponse;
import com.getit.listing.dto.UpdateListingRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.exc.UnrecognizedPropertyException;
import tools.jackson.core.JacksonException;
import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.idempotency.Idempotent;
import com.getit.common.security.CurrentUserProvider;
import java.util.List;
import java.util.Set;

/**
 * 매물 API. 계약의 정본은 docs/api/listing-api.md다.
 *
 * <p>세 경로 중 상세 조회만 공개 읽기다({@code §1.3}). 공개 여부는
 * {@code SecurityConfig.PUBLIC_GET}이 선언한다.
 *
 * <p>{@code Idempotency-Key}는 <b>등록 하나에만</b> 붙는다({@code LIST-REG-009}). 외부 호출은 없지만
 * 등록은 새 행을 만드는 명령이라, 응답을 못 받은 판매자가 다시 누르면 같은 매물이 두 건
 * 생긴다 — 자동구매 생성과 같은 이유다. 수정은 {@code version}이 이미 중복 적용을 막는다.
 *
 * <p>숨김·영구삭제·내 매물 목록·재활성({@code S15P21B105-53})과 OCR 자동 채움
 * ({@code S15P21B105-54})은 이 클래스에 아직 없다. 없는 경로는 404여야 하므로 자리만 잡아 두는
 * 스텁 메서드를 두지 않는다.
 */
@RestController
@RequestMapping("/api/listings")
public class ListingController {

    private final ListingRegistrationService registrationService;
    private final ListingService listingService;
    private final SellerEligibilityReader eligibilityReader;
    private final CurrentUserProvider currentUser;
    private final ObjectMapper mapper;

    public ListingController(
            ListingRegistrationService registrationService, ListingService listingService,
            SellerEligibilityReader eligibilityReader, CurrentUserProvider currentUser, ObjectMapper mapper) {

        this.registrationService = registrationService;
        this.listingService = listingService;
        this.eligibilityReader = eligibilityReader;
        this.currentUser = currentUser;
        this.mapper = mapper;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Idempotent(operation = "CREATE_LISTING", resourceType = "LISTING")
    public ListingResponse register(@RequestBody JsonNode body) {
        eligibilityReader.requireEligible(currentUser.requireUserId());
        CreateListingRequest request = decode(body, CreateListingRequest.class);
        rejectForbiddenFields(body, request.seatType(), request.type());
        return registrationService.register(request);
    }

    /** 공개 읽기. 토큰이 실려 있으면 가격제안 파생값이 함께 채워진다. */
    @GetMapping("/{listingId}")
    public ListingResponse detail(@PathVariable Long listingId) {
        return listingService.detail(listingId);
    }

    @PatchMapping("/{listingId}")
    public ListingResponse update(
            @PathVariable Long listingId, @RequestBody JsonNode body) {

        if (body.has("performanceId") || body.has("sessionStartsAt")) {
            throw ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT, "FIELD_NOT_EDITABLE", "공연과 회차는 수정할 수 없습니다.");
        }
        return registrationService.update(listingId, decode(body, UpdateListingRequest.class));
    }

    private <T> T decode(JsonNode body, Class<T> type) {
        if (!body.isObject()) throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        try {
            return mapper.treeToValue(body, type);
        } catch (UnrecognizedPropertyException e) {
            throw ApiException.of(HttpStatus.BAD_REQUEST, "UNKNOWN_FIELD", "허용되지 않은 요청 필드입니다.");
        } catch (JacksonException e) {
            throw ApiException.validation(List.of(new FieldErrorItem("body", "INVALID_TYPE", "입력 형식을 확인해 주세요.")));
        }
    }

    private static void rejectForbiddenFields(JsonNode body, String seatType, String listingType) {
        Set<String> forbidden = "STANDING".equals(seatType)
                ? Set.of("floor", "rowNo", "seatNumbers") : Set.of("entryNo");
        for (String key : forbidden) {
            if (body.has(key)) throw ApiException.of(HttpStatus.UNPROCESSABLE_CONTENT,
                    "SEAT_FIELDS_NOT_ALLOWED", "좌석유형에 맞는 항목만 입력해 주세요.");
        }
        Set<String> prices = "DUTCH".equals(listingType) ? Set.of("price", "negotiable") : Set.of("dutch");
        List<FieldErrorItem> misplaced = prices.stream().sorted().filter(body::has)
                .map(field -> new FieldErrorItem(field, "FIELD_NOT_EDITABLE", "매물유형에 맞는 가격을 입력해 주세요."))
                .toList();
        if (!misplaced.isEmpty()) {
            throw ApiException.validation(misplaced);
        }
    }
}
