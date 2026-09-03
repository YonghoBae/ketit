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
}
