package com.getit.listing;

import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.web.QueryParameters;
import com.getit.payment.PaymentOrchestrator;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.util.MultiValueMap;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/listings")
public class ListingLifecycleController {
    private final ListingLifecycleService service;
    private final MyListingsReader reader;
    private final PaymentOrchestrator payments;
    public ListingLifecycleController(ListingLifecycleService service,MyListingsReader reader,PaymentOrchestrator payments) { this.service=service; this.reader=reader; this.payments=payments; }

    @PostMapping("/{id}/hide")
    public ListingLifecycleService.StateResponse hide(@PathVariable Long id,@RequestBody JsonNode body,HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        return service.hide(id,version(body),false);
    }

    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id,@RequestParam MultiValueMap<String,String> params) {
        if(params.size()!=1 || params.get("version")==null || params.get("version").size()!=1) throw ApiException.of(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","version을 입력해 주세요.");
        try { service.hide(id,Integer.valueOf(params.getFirst("version")),true); }
        catch(NumberFormatException e) { throw ApiException.of(ErrorCode.VALIDATION_FAILED); }
    }

    @PostMapping("/{id}/reactivate")
    public ListingLifecycleService.StateResponse reactivate(@PathVariable Long id,@RequestBody JsonNode body,HttpServletRequest request) {
        QueryParameters.requireOnly(request);
        var claim=service.reactivate(id,version(body));
        claim.paymentId().ifPresent(payments::authorize);
        return service.state(id);
    }

    @GetMapping("/mine")
    public MyListingsReader.Page mine(@RequestParam MultiValueMap<String,String> params,CursorPageRequest page) {
        Set<String> allowed=Set.of("status","deleted","cursor","limit");
        boolean unknownKey=params.keySet().stream().anyMatch(k->!allowed.contains(k));
        // `status`만 여러 번 올 수 있다. 판매 관리의 `판매 중` 탭이 "팔린 것 빼고 전부"를
        // 물어야 하는데, 상태 어휘를 늘리지 않고 그것을 표현하는 방법이 열거뿐이다.
        boolean repeatedKey=params.entrySet().stream().anyMatch(e->!e.getKey().equals("status") && e.getValue().size()!=1);
        if(unknownKey || repeatedKey) throw ApiException.of(ErrorCode.MALFORMED_REQUEST);
        return reader.read(params.get("status"),params.getFirst("deleted"),page);
    }

    private static Integer version(JsonNode body) {
        if(!body.isObject() || !Set.of("version").containsAll(body.propertyNames())) throw ApiException.of(HttpStatus.BAD_REQUEST,"UNKNOWN_FIELD","허용되지 않은 요청 필드입니다.");
        var v=body.get("version");
        if(v==null || v.isNull()) return null;
        if(!v.isIntegralNumber() || !v.canConvertToInt()) throw ApiException.of(ErrorCode.VALIDATION_FAILED);
        return v.asInt();
    }
}
