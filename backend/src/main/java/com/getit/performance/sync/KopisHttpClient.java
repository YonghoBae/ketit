package com.getit.performance.sync;

import java.io.ByteArrayInputStream;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.xml.parsers.DocumentBuilderFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.w3c.dom.NodeList;

/** 실제 응답의 UTF-8 XML 선언을 보존하기 위해 문자열이 아닌 바이트 배열로 파싱한다. */
@Component
public class KopisHttpClient implements KopisClient {

    private static final DateTimeFormatter KOPIS_DATE = DateTimeFormatter.ofPattern("yyyy.MM.dd");

    private final RestClient restClient;
    private final KopisProperties properties;
    private final KopisRequestThrottler throttler;

    public KopisHttpClient(
            RestClient kopisRestClient,
            KopisProperties properties,
            KopisRequestThrottler throttler) {
        this.restClient = kopisRestClient;
        this.properties = properties;
        this.throttler = throttler;
    }

    @Override
    public Page getPerformances(LocalDate startsOn, LocalDate endsOn, int page, int rows) {
        Document document = get(uri -> uri
                .path("/pblprfr")
                .queryParam("service", properties.getApiKey())
                .queryParam("stdate", startsOn.format(DateTimeFormatter.BASIC_ISO_DATE))
                .queryParam("eddate", endsOn.format(DateTimeFormatter.BASIC_ISO_DATE))
                .queryParam("cpage", page)
                .queryParam("rows", rows)
                .build());
        requireRoot(document, "dbs");
        List<String> ids = elements(document, "db").stream()
                .map(element -> requiredText(element, "mt20id"))
                .toList();
        return new Page(ids, ids.size() == rows);
    }

    @Override
    public Detail getPerformance(String kopisId) {
        Document document = get(uri -> uri
                .path("/pblprfr/{kopisId}")
                .queryParam("service", properties.getApiKey())
                .build(kopisId));
        Element element = singleDb(document);
        String responseId = requiredText(element, "mt20id");
        if (!kopisId.equals(responseId)) {
            throw malformed("공연 상세 식별자가 요청과 다릅니다.");
        }
        return new Detail(
                responseId,
                requiredText(element, "prfnm"),
                requiredDate(element, "prfpdfrom"),
                requiredDate(element, "prfpdto"),
                optionalText(element, "genrenm"),
                httpsPoster(optionalText(element, "poster")),
                venueName(optionalText(element, "fcltynm")),
                optionalText(element, "mt10id"),
                optionalText(element, "pcseguidance"),
                castNames(optionalText(element, "prfcast")),
                minAgeMonths(optionalText(element, "prfage")));
    }

    /**
     * 포스터 주소를 https로 올린다.
     *
     * <p>KOPIS는 포스터 URL을 {@code http://www.kopis.or.kr/...}로 준다. 우리 화면이 https이므로
     * 그대로 쓰면 혼재 콘텐츠가 되어 브라우저가 이미지를 막는다(실측: HTTPS 전환 후 포스터
     * 10건이 http로 불렸다). 같은 경로를 https로 부르면 {@code www}가 없는 도메인으로 301된 뒤
     * 정상 응답한다 — 그래서 스킴만 바꿔도 충분하고 경로를 다시 쓸 필요가 없다.
     *
     * <p>여기서 처리하는 이유는 저장 전에 한 번만 하면 되기 때문이다. 응답 조립이나 프론트에서
     * 고치면 같은 변환이 여러 곳으로 번진다.
     */
    private static String httpsPoster(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.startsWith("http://") ? "https://" + trimmed.substring("http://".length()) : trimmed;
    }

    /**
     * 공연장 이름에서 같은 말을 두 번 적은 괄호를 없앤다.
     *
     * <p>KOPIS {@code fcltynm}은 {@code 시설명 (홀명)} 꼴인데, 홀이 하나뿐인 공연장은 홀명에
     * 시설명을 그대로 넣어 준다. 그러면 {@code 정극장 (구. M시어터) (정극장 (구. M시어터) )}처럼
     * 같은 문구가 두 번 보인다(실측: 화면에서 줄이 넘쳐 두 줄을 먹었다). 괄호 안이 앞부분과
     * 같을 때만 괄호를 떼고, 다를 때는 KOPIS가 넣은 군더더기 공백만 정리한다.
     *
     * <p>{@link #httpsPoster}와 같은 이유로 저장 전에 한 번만 처리한다 — 응답 조립이나 프론트에서
     * 고치면 같은 변환이 여러 곳으로 번진다.
     */
    private static String venueName(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (!trimmed.endsWith(")")) {
            return trimmed;
        }
        int open = matchingOpenParen(trimmed);
        if (open <= 0) {
            return trimmed;
        }
        String facility = trimmed.substring(0, open).trim();
        String hall = trimmed.substring(open + 1, trimmed.length() - 1).trim();
        if (facility.isEmpty() || hall.isEmpty()) {
            return trimmed;
        }
        return hall.equals(facility) ? facility : facility + " (" + hall + ")";
    }

    /** 끝 괄호와 짝이 되는 여는 괄호 위치. 괄호가 중첩돼 있어 뒤에서부터 깊이를 센다. */
    private static int matchingOpenParen(String value) {
        int depth = 0;
        for (int index = value.length() - 1; index >= 0; index--) {
            char character = value.charAt(index);
            if (character == ')') {
                depth++;
            } else if (character == '(') {
                depth--;
                if (depth == 0) {
                    return index;
                }
            }
        }
        return -1;
    }

    /**
     * 출연진 문자열({@code prfcast}, 예: {@code 이성준, 김지훈 등}). 컬럼 길이(1000자)를 넘으면 자른다 —
     * 검색어 부분 일치에만 쓰므로 뒤쪽 이름 몇 개를 잃는 편이 적재 실패보다 낫다.
     */
    private static String castNames(String raw) {
        if (raw == null) {
            return null;
        }
        return raw.length() > 1000 ? raw.substring(0, 1000) : raw;
    }

    private static final Pattern AGE_YEARS = Pattern.compile("(\\d{1,2})\\s*세\\s*이상");
    private static final Pattern AGE_MONTHS = Pattern.compile("(\\d{1,3})\\s*개월\\s*이상");

    /**
     * 관람연령({@code prfage}, 예: {@code 만 7세 이상}·{@code 48개월 이상}·{@code 전체 관람가})을 개월로 푼다.
     * 이 세 꼴이 2026-09-25 실측 388건 중 387건이다. 다른 꼴은 추측하지 않고 NULL로 둔다 — 필터는
     * NULL을 거르지 않는다({@code SRCH-FLT-013}).
     */
    static Integer minAgeMonths(String raw) {
        if (raw == null) {
            return null;
        }
        if (raw.contains("전체")) {
            return 0;
        }
        // "만 7세 이상 (24개월 이상 입장)"처럼 둘 다 있으면 세 단위가 관람등급이다.
        Matcher years = AGE_YEARS.matcher(raw);
        if (years.find()) {
            return Integer.parseInt(years.group(1)) * 12;
        }
        Matcher months = AGE_MONTHS.matcher(raw);
        return months.find() ? Integer.parseInt(months.group(1)) : null;
    }

    @Override
    public Integer getSeatScale(String facilityId) {
        Document document = get(uri -> uri
                .path("/prfplc/{facilityId}")
                .queryParam("service", properties.getApiKey())
                .build(facilityId));
        Element element = singleDb(document);
        String raw = optionalText(element, "seatscale");
        if (raw == null) {
            return null;
        }
        try {
            int value = Integer.parseInt(raw.replace(",", ""));
            if (value < 0) {
                throw new NumberFormatException("negative");
            }
            return value;
        } catch (NumberFormatException e) {
            throw malformed("공연시설 객석수가 정수가 아닙니다.", e);
        }
    }

    private Document get(java.util.function.Function<org.springframework.web.util.UriBuilder, java.net.URI> uri) {
        try {
            throttler.awaitPermit();
            byte[] body = restClient.get().uri(uri).retrieve().body(byte[].class);
            if (body == null || body.length == 0) {
                throw malformed("KOPIS 응답 본문이 비어 있습니다.");
            }
            return parse(body);
        } catch (KopisException e) {
            throw e;
        } catch (RestClientException e) {
            throw new KopisException(
                    SyncFailureReason.KOPIS_CALL_FAILED, "KOPIS 호출에 실패했습니다.", e);
        } catch (Exception e) {
            throw malformed("KOPIS XML을 해석할 수 없습니다.", e);
        }
    }

    private Document parse(byte[] body) throws Exception {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
        factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        return factory.newDocumentBuilder().parse(new ByteArrayInputStream(body));
    }

    private Element singleDb(Document document) {
        requireRoot(document, "dbs");
        List<Element> elements = elements(document, "db");
        if (elements.size() != 1) {
            throw malformed("KOPIS 상세 응답 건수가 1건이 아닙니다.");
        }
        return elements.getFirst();
    }

    private void requireRoot(Document document, String expected) {
        if (document.getDocumentElement() == null
                || !expected.equals(document.getDocumentElement().getTagName())) {
            throw malformed("KOPIS 응답 루트가 올바르지 않습니다.");
        }
    }

    private List<Element> elements(Document document, String name) {
        NodeList nodes = document.getElementsByTagName(name);
        List<Element> result = new ArrayList<>(nodes.getLength());
        for (int index = 0; index < nodes.getLength(); index++) {
            Node node = nodes.item(index);
            if (node instanceof Element element) {
                result.add(element);
            }
        }
        return result;
    }

    private LocalDate requiredDate(Element element, String name) {
        String raw = requiredText(element, name);
        try {
            return LocalDate.parse(raw, KOPIS_DATE);
        } catch (DateTimeParseException e) {
            throw malformed("KOPIS 날짜 형식이 올바르지 않습니다.", e);
        }
    }

    private String requiredText(Element element, String name) {
        String value = optionalText(element, name);
        if (value == null) {
            throw new KopisException(
                    SyncFailureReason.REQUIRED_FIELD_MISSING,
                    "KOPIS 필수 필드가 누락되었습니다: " + name);
        }
        return value;
    }

    private String optionalText(Element element, String name) {
        NodeList nodes = element.getElementsByTagName(name);
        if (nodes.getLength() == 0) {
            return null;
        }
        String value = nodes.item(0).getTextContent();
        return value == null || value.isBlank() ? null : value.trim();
    }

    private KopisException malformed(String message) {
        return new KopisException(SyncFailureReason.MALFORMED_RESPONSE, message);
    }

    private KopisException malformed(String message, Throwable cause) {
        return new KopisException(SyncFailureReason.MALFORMED_RESPONSE, message, cause);
    }
}
