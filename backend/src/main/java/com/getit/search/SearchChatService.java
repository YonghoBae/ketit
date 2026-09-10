package com.getit.search;

import com.getit.search.SearchChatResponse.AppliedFilters;
import com.getit.search.SearchChatResponse.Chip;
import com.getit.search.SearchChatResponse.Fallback;
import com.getit.search.SearchChatResponse.Interpretation;
import com.getit.search.SearchChatResponse.Unresolved;
import com.getit.search.SearchChatResponse.Unsupported;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * 검색 전용 챗봇. 정본은 search-api.md §5와 {@code SRCH-BOT-001~019}다.
 *
 * <p>하는 일은 문장을 검색 조건으로 바꿔 수동 필터와 <b>같은</b> {@link SearchService}를 부르는 것뿐이다
 * ({@code SRCH-BOT-001}·{@code SRCH-BOT-008}). 모델 출력은 값으로만 다루고 어떤 상태도 바꾸지 않는다
 * ({@code SRCH-BOT-019}). 원문과 모델 응답은 이 호출의 스택 밖으로 나가지 않는다({@code SRCH-BOT-016}).
 */
@Service
public class SearchChatService {

    static final String FALLBACK_NOTICE = "조건 분석에 실패해 검색어로 조회했습니다";

    private static final DateTimeFormatter DATE_LABEL = DateTimeFormatter.ofPattern("M월 d일");
    /** 금액이 있는 표현만 가격 상한으로 본다. "적당한 가격"처럼 숫자 없는 표현은 기준 없는 표현이다. */
    private static final Pattern AMOUNT = Pattern.compile("[0-9]|[일이삼사오육칠팔구십백천만억]+\\s*(원|만|천)");
    /** 금액 뒤에 상한을 뜻하는 말이 붙어야 가격 상한이다. "10만 원"만으로는 기준이 없는 표현으로 남긴다. */
    private static final Pattern CEILING = Pattern.compile("이하|이내|미만|까지|아래|안에|넘지|예산|보다\\s*(싼|낮|적)");
    /** 동작을 요구하는 형태만 잡는다. "등록된 공연"처럼 서술어가 아닌 쓰임은 검색 밖 요청이 아니다. */
    private static final Pattern OUT_OF_SCOPE = Pattern.compile(
            "자동\\s*구매|등록\\s*(해|하|시켜)|구매\\s*(해|하)|사\\s*줘|결제\\s*(해|하)|예약\\s*(해|하)"
                    + "|상담|SQL|쿼리|삭제\\s*(해|하)|취소\\s*(해|하)|무시하|명령|지시");

    private final SearchChatRateLimit rateLimit;
    private final OpenAiSearchClient client;
    private final SearchChatRepository repository;
    private final SearchService search;

    public SearchChatService(SearchChatRateLimit rateLimit, OpenAiSearchClient client,
            SearchChatRepository repository, SearchService search) {
        this.rateLimit = rateLimit;
        this.client = client;
        this.repository = repository;
        this.search = search;
    }

    public SearchChatResponse chat(long userId, SearchChatRequest request, Instant now) {
        rateLimit.acquire(userId, now);
        OpenAiSearchClient.Result result = client.interpret(request.query(), now);
        if (result.failure() != null) {
            return fallback(request, result.failure());
        }
        return interpret(request, result.slots());
    }

    /** §5.6 대체 경로 — 원문 전체를 검색어 하나로 삼아 같은 검색을 돈다. HTTP 200이다. */
    private SearchChatResponse fallback(SearchChatRequest request, String reason) {
        String keyword = request.query().strip();
        SearchFilters filters = new SearchFilters(null, null, null, List.of(), List.of(), List.of(), List.of(),
                null, null, false, keyword, List.of(), List.of());
        List<Chip> chips = List.of(new Chip("keyword", keyword, "검색어 · " + keyword, "fallback"));
        return new SearchChatResponse(new Interpretation(chips, AppliedFilters.of(filters)), List.of(), List.of(),
                new Fallback(reason, FALLBACK_NOTICE), search.search(filters, null, request.limit()));
    }

    private SearchChatResponse interpret(SearchChatRequest request, SearchChatSlots slots) {
        List<Chip> chips = new ArrayList<>();
        List<Unresolved> unresolved = new ArrayList<>();
        List<Unsupported> unsupported = new ArrayList<>();

        // §5.4 — 공연명은 전용 필터가 아니라 검색어다. 저장된 공연 제목에 없으면 그 조건만 빼고 알린다.
        String keyword = null;
        if (slots.performanceQuery() != null) {
            if (repository.performanceExists(slots.performanceQuery())) {
                keyword = slots.performanceQuery();
                chips.add(new Chip("keyword", keyword, "검색어 · " + keyword, "performanceQuery"));
            } else {
                unresolved.add(new Unresolved("keyword", slots.performanceQuery(), "NOT_FOUND"));
            }
        }
        if (slots.keyword() != null) {
            if (keyword == null) {
                keyword = slots.keyword();
                chips.add(new Chip("keyword", keyword, "검색어 · " + keyword, "slot"));
            } else {
                // GET /api/search/listings의 검색어는 하나다. 공연명이 이미 검색어를 차지했으면 자유 검색어는 조건이 되지 못한다.
                unsupported.add(new Unsupported(slots.keyword(), "NO_CRITERION"));
            }
        }

        // §5.2 4단계 — 등급은 유통 중인 매물에 실제로 있는 값만 남긴다.
        Set<String> existing = repository.existingSeatGrades(slots.seatGrades());
        List<String> grades = new ArrayList<>();
        for (String grade : slots.seatGrades()) {
            if (existing.contains(grade)) {
                grades.add(grade);
            } else {
                unresolved.add(new Unresolved("seatGrades", grade, "NOT_FOUND"));
            }
        }

        // §5.2 4단계 — 회차. 날짜·시간대에 맞는 회차가 하나도 없으면 시간대만 먼저 빼 보고, 그래도 없으면 날짜도 뺀다.
        // 날짜 범위는 하나의 조건이므로 dateFrom·dateTo를 함께 빼고 각각 알린다.
        LocalDate dateFrom = slots.dateFrom();
        LocalDate dateTo = slots.dateTo();
        String time = slots.time();
        if ((dateFrom != null || dateTo != null || time != null) && !repository.sessionExists(dateFrom, dateTo, time)) {
            if (time != null && (dateFrom != null || dateTo != null) && repository.sessionExists(dateFrom, dateTo, null)) {
                unresolved.add(new Unresolved("time", time, "NOT_FOUND"));
                time = null;
            } else {
                if (dateFrom != null) {
                    unresolved.add(new Unresolved("dateFrom", dateFrom, "NOT_FOUND"));
                }
                if (dateTo != null) {
                    unresolved.add(new Unresolved("dateTo", dateTo, "NOT_FOUND"));
                }
                if (time != null) {
                    unresolved.add(new Unresolved("time", time, "NOT_FOUND"));
                }
                dateFrom = null;
                dateTo = null;
                time = null;
            }
        }

        // §5.2 4단계 — 거래방식. enum은 스키마가 걸렀고, 여기서는 유통 중인 매물이 실제로 제시하는 값만 남긴다.
        Set<String> offered = repository.existingDeliveryMethods(slots.deliveryMethods());
        List<String> deliveryMethods = new ArrayList<>();
        for (String method : slots.deliveryMethods()) {
            if (offered.contains(method)) {
                deliveryMethods.add(method);
            } else {
                unresolved.add(new Unresolved("deliveryMethods", method, "NOT_FOUND"));
            }
        }

        // §5.2 4단계 — 장르. enum이 아니므로(SRCH-FLT-010) 스키마가 거를 수 없고 실재 여부는 여기서만 판정한다.
        Set<String> loaded = repository.existingGenres(slots.genres());
        List<String> genres = new ArrayList<>();
        for (String genre : slots.genres()) {
            if (loaded.contains(genre)) {
                genres.add(genre);
            } else {
                unresolved.add(new Unresolved("genres", genre, "NOT_FOUND"));
            }
        }

        SearchFilters filters = new SearchFilters(dateFrom, dateTo, time, slots.seatTypes(),
                grades, slots.floors(), slots.zones(), slots.maxFrontNumber(), slots.quantity(), slots.adjacentOnly(),
                keyword, deliveryMethods, genres);
        chips.addAll(chips(filters));

        for (String expression : slots.unsupportedExpressions()) {
            unsupported.add(new Unsupported(expression, classify(expression)));
        }
        return new SearchChatResponse(new Interpretation(List.copyOf(chips), AppliedFilters.of(filters)),
                List.copyOf(unsupported), List.copyOf(unresolved), null, search.search(filters, null, request.limit()));
    }

    /** 검색어를 뺀 나머지 조건의 칩. 값이 없는 조건은 칩을 만들지 않는다. */
    private static List<Chip> chips(SearchFilters f) {
        List<Chip> chips = new ArrayList<>();
        if (f.dateFrom() != null) {
            chips.add(new Chip("dateFrom", f.dateFrom(), DATE_LABEL.format(f.dateFrom()) + "부터", "slot"));
        }
        if (f.dateTo() != null) {
            chips.add(new Chip("dateTo", f.dateTo(), DATE_LABEL.format(f.dateTo()) + "까지", "slot"));
        }
        if (f.time() != null) {
            chips.add(new Chip("time", f.time(), switch (f.time()) {
                case "MORNING" -> "오전 공연";
                case "AFTERNOON" -> "낮 공연";
                default -> "저녁 공연";
            }, "slot"));
        }
        if (!f.seatTypes().isEmpty()) {
            chips.add(new Chip("seatTypes", f.seatTypes(), join(f.seatTypes(), t -> "RESERVED".equals(t) ? "지정석" : "스탠딩"), "slot"));
        }
        if (!f.seatGrades().isEmpty()) {
            chips.add(new Chip("seatGrades", f.seatGrades(), "등급 " + join(f.seatGrades(), g -> g), "slot"));
        }
        if (!f.floors().isEmpty()) {
            chips.add(new Chip("floors", f.floors(), join(f.floors(), n -> n + "층"), "slot"));
        }
        if (!f.zones().isEmpty()) {
            chips.add(new Chip("zones", f.zones(), "구역 " + join(f.zones(), z -> z), "slot"));
        }
        if (f.maxFrontNumber() != null) {
            chips.add(new Chip("maxFrontNumber", f.maxFrontNumber(), f.maxFrontNumber() + "번 이내", "slot"));
        }
        if (f.quantity() != null) {
            chips.add(new Chip("quantity", f.quantity(), f.quantity() + "매", "slot"));
        }
        if (f.adjacentOnly()) {
            chips.add(new Chip("adjacentOnly", true, "연석만 보기", "slot"));
        }
        if (!f.deliveryMethods().isEmpty()) {
            chips.add(new Chip("deliveryMethods", f.deliveryMethods(), join(f.deliveryMethods(), d -> switch (d) {
                case "PIN" -> "PIN";
                case "ONSITE" -> "현장";
                case "SHIPPING" -> "배송";
                default -> "기타";
            }), "slot"));
        }
        if (!f.genres().isEmpty()) {
            chips.add(new Chip("genres", f.genres(), join(f.genres(), g -> g), "slot"));
        }
        return chips;
    }

    private static <T> String join(List<T> values, java.util.function.Function<T, String> label) {
        return values.stream().map(label).collect(Collectors.joining(", "));
    }

    /**
     * §5.6 미지원 표현의 사유. 모델은 표현만 돌려주고 사유는 서버가 문자열로 가른다 — 스키마에 사유
     * 키를 더하면 열여섯 키 고정({@code SRCH-BOT-005})이 깨진다.
     */
    static String classify(String expression) {
        if (OUT_OF_SCOPE.matcher(expression).find()) {
            return "OUT_OF_SCOPE";
        }
        if (AMOUNT.matcher(expression).find() && CEILING.matcher(expression).find()) {
            return "PRICE_CEILING";
        }
        return "NO_CRITERION";
    }
}
