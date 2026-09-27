package com.getit.performance.sync;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class KopisHttpClientTest {

    private MockRestServiceServer server;
    private KopisHttpClient client;

    @BeforeEach
    void setUp() {
        KopisProperties properties = new KopisProperties();
        properties.setApiKey("test-key");
        properties.setMinRequestInterval(Duration.ZERO);
        RestClient.Builder builder = RestClient.builder().baseUrl("http://kopis.test");
        server = MockRestServiceServer.bindTo(builder).build();
        client = new KopisHttpClient(
                builder.build(), properties, new KopisRequestThrottler(properties));
    }

    @Test
    void mapsVerifiedPerformanceDetailFieldsWithoutParsingSchedule() {
        String xml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <dbs><db>
                  <mt20id>PF299911</mt20id><prfnm>테스트 공연</prfnm>
                  <prfpdfrom>2026.09.01</prfpdfrom><prfpdto>2026.09.27</prfpdto>
                  <fcltynm>테스트 극장</fcltynm><genrenm>뮤지컬</genrenm>
                  <poster>https://example.com/poster.gif</poster><mt10id>FC003987</mt10id>
                  <pcseguidance>VIP석 150,000원</pcseguidance>
                  <dtguidance>금요일(19:30)</dtguidance>
                </db></dbs>
                """;
        server.expect(request -> assertThat(request.getURI().getPath())
                        .isEqualTo("/pblprfr/PF299911"))
                .andRespond(withSuccess(xml.getBytes(StandardCharsets.UTF_8), MediaType.APPLICATION_XML));

        KopisClient.Detail detail = client.getPerformance("PF299911");

        assertThat(detail.title()).isEqualTo("테스트 공연");
        assertThat(detail.startsOn()).isEqualTo(LocalDate.of(2026, 9, 1));
        assertThat(detail.endsOn()).isEqualTo(LocalDate.of(2026, 9, 27));
        assertThat(detail.facilityId()).isEqualTo("FC003987");
        assertThat(detail.priceGuidance()).isEqualTo("VIP석 150,000원");
        server.verify();
    }

    @Test
    void 포스터_주소를_https로_올린다() {
        // KOPIS는 http://www.kopis.or.kr/... 로 준다. 우리 화면이 https라 그대로 쓰면
        // 혼재 콘텐츠가 되어 브라우저가 이미지를 막는다.
        String xml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <dbs><db>
                  <mt20id>PF299912</mt20id><prfnm>포스터 공연</prfnm>
                  <prfpdfrom>2026.09.01</prfpdfrom><prfpdto>2026.09.27</prfpdto>
                  <poster>http://www.kopis.or.kr/upload/pfmPoster/PF_a.jpg</poster>
                </db></dbs>
                """;
        server.expect(request -> assertThat(request.getURI().getPath())
                        .isEqualTo("/pblprfr/PF299912"))
                .andRespond(withSuccess(xml.getBytes(StandardCharsets.UTF_8), MediaType.APPLICATION_XML));

        KopisClient.Detail detail = client.getPerformance("PF299912");

        assertThat(detail.posterUrl()).isEqualTo("https://www.kopis.or.kr/upload/pfmPoster/PF_a.jpg");
    }

    @Test
    void 홀명이_시설명과_같으면_괄호를_떼고_한_번만_남긴다() {
        // 홀이 하나뿐인 공연장은 KOPIS가 홀명에 시설명을 그대로 넣어, 화면에 같은 문구가 두 번 찍힌다.
        String xml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <dbs><db>
                  <mt20id>PF299913</mt20id><prfnm>행오버</prfnm>
                  <prfpdfrom>2026.09.11</prfpdfrom><prfpdto>2026.11.30</prfpdto>
                  <fcltynm>정극장 (구. M시어터, 구.하모니아트홀) (정극장 (구. M시어터, 구.하모니아트홀) )</fcltynm>
                </db></dbs>
                """;
        server.expect(request -> assertThat(request.getURI().getPath())
                        .isEqualTo("/pblprfr/PF299913"))
                .andRespond(withSuccess(xml.getBytes(StandardCharsets.UTF_8), MediaType.APPLICATION_XML));

        KopisClient.Detail detail = client.getPerformance("PF299913");

        assertThat(detail.venueName()).isEqualTo("정극장 (구. M시어터, 구.하모니아트홀)");
    }

    @Test
    void 홀명이_다르면_시설명과_함께_남기고_군더더기_공백만_지운다() {
        String xml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <dbs><db>
                  <mt20id>PF299914</mt20id><prfnm>다홀 공연</prfnm>
                  <prfpdfrom>2026.09.11</prfpdfrom><prfpdto>2026.11.30</prfpdto>
                  <fcltynm>세종문화회관 (대극장 )</fcltynm>
                </db></dbs>
                """;
        server.expect(request -> assertThat(request.getURI().getPath())
                        .isEqualTo("/pblprfr/PF299914"))
                .andRespond(withSuccess(xml.getBytes(StandardCharsets.UTF_8), MediaType.APPLICATION_XML));

        KopisClient.Detail detail = client.getPerformance("PF299914");

        assertThat(detail.venueName()).isEqualTo("세종문화회관 (대극장)");
    }

    @Test
    void readsSeatScaleFromFacilityDetail() {
        String xml = """
                <?xml version="1.0" encoding="UTF-8"?>
                <dbs><db><mt10id>FC003987</mt10id><seatscale>1,250</seatscale></db></dbs>
                """;
        server.expect(request -> assertThat(request.getURI().getPath())
                        .isEqualTo("/prfplc/FC003987"))
                .andRespond(withSuccess(xml.getBytes(StandardCharsets.UTF_8), MediaType.APPLICATION_XML));

        assertThat(client.getSeatScale("FC003987")).isEqualTo(1250);
        server.verify();
    }

    /** PERF-BATCH-009: 실측 388건의 세 꼴을 개월로 푼다. 다른 꼴은 추측하지 않는다. */
    @Test
    void parsesAgeLimitIntoMonths() {
        assertThat(KopisHttpClient.minAgeMonths("만 7세 이상")).isEqualTo(84);
        assertThat(KopisHttpClient.minAgeMonths("48개월 이상")).isEqualTo(48);
        assertThat(KopisHttpClient.minAgeMonths("전체 관람가")).isZero();
        assertThat(KopisHttpClient.minAgeMonths("만 7세 이상 (24개월 이상 입장)")).isEqualTo(84);
        assertThat(KopisHttpClient.minAgeMonths("초등학생 이상")).isNull();
        assertThat(KopisHttpClient.minAgeMonths(null)).isNull();
    }
}
