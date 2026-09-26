package com.getit.search;

import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.Parameters;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.media.Schema;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** 두 API에 동일한 쿼리 계약을 문서화한다. 콤마 목록은 문자열로 전송한다. */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Parameters({
    @Parameter(name = "dateFrom", in = ParameterIn.QUERY, description = "KST 공연 날짜 범위 시작", schema = @Schema(type = "string", format = "date")),
    @Parameter(name = "dateTo", in = ParameterIn.QUERY, description = "KST 공연 날짜 범위 끝(포함)", schema = @Schema(type = "string", format = "date")),
    @Parameter(name = "time", in = ParameterIn.QUERY, schema = @Schema(allowableValues = {"MORNING", "AFTERNOON", "EVENING"})),
    @Parameter(name = "seatTypes", in = ParameterIn.QUERY, description = "RESERVED,STANDING 콤마 목록"),
    @Parameter(name = "seatGrades", in = ParameterIn.QUERY, description = "등급 콤마 목록, 항목당 30자 이하"),
    @Parameter(name = "floors", in = ParameterIn.QUERY, description = "1 이상 층 콤마 목록. STANDING만 선택하면 무시"),
    @Parameter(name = "zones", in = ParameterIn.QUERY, description = "구역 콤마 목록, 항목당 30자 이하"),
    @Parameter(name = "maxFrontNumber", in = ParameterIn.QUERY, description = "모든 좌석/입장번호에 적용하는 상한", schema = @Schema(type = "integer", minimum = "1")),
    @Parameter(name = "quantity", in = ParameterIn.QUERY, description = "정확히 일치하는 매수", schema = @Schema(type = "integer", minimum = "1")),
    @Parameter(name = "adjacentOnly", in = ParameterIn.QUERY, description = "연석 보증 지정석만 보기", schema = @Schema(type = "boolean")),
    @Parameter(name = "keyword", in = ParameterIn.QUERY, description = "공연명·공연장명·출연진·매물 설명 부분 일치, 1–200자"),
    @Parameter(name = "deliveryMethods", in = ParameterIn.QUERY, description = "PIN,ONSITE,SHIPPING,OTHER 콤마 목록(하나라도 일치)"),
    @Parameter(name = "genres", in = ParameterIn.QUERY,
            description = "장르 콤마 목록, 항목당 50자 이하. enum이 아니라 performance.genre 적재 문자열 완전 일치이므로, 매물이 없는 값은 422가 아니라 자동 해제된다"),
    @Parameter(name = "maxUnitPrice", in = ParameterIn.QUERY, description = "장당 유효단가 상한(원). DUTCH는 조회 시각 현재가로 비교한다",
            schema = @Schema(type = "integer", minimum = "1")),
    @Parameter(name = "viewerAge", in = ParameterIn.QUERY, description = "관람자 나이(만). 관람연령이 이 나이보다 높은 공연의 매물을 뺀다. 관람연령을 모르는 공연은 남긴다",
            schema = @Schema(type = "integer", minimum = "1")),
    @Parameter(name = "performanceIds", in = ParameterIn.QUERY,
            description = "공연 ID 콤마 목록, 최대 30개. 챗봇 주제 해석(POST /api/search/chat)이 만든 값을 다음 요청으로 옮길 때 쓴다. 옵션 목록도 자동 해제도 없다")
})
public @interface SearchFilterParameters {
}
