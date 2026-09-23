package com.getit.listing.ocr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.getit.TestcontainersConfiguration;
import com.getit.common.security.JwtTokenService;
import com.getit.common.security.Role;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class TicketOcrApiTest {
    private static final AtomicLong USERS = new AtomicLong(54000);
    private static final byte[] PNG = {(byte)137,80,78,71,13,10,26,10};
    @Autowired MockMvc mvc;
    @Autowired JwtTokenService tokens;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcClient jdbc;
    @MockitoBean OpenAiTicketReader reader;
    private String authorization;

    @BeforeEach
    void setUp() {
        authorization = "Bearer " + tokens.issueAccessToken(USERS.incrementAndGet(), Role.USER);
        jdbc.sql("INSERT INTO performance(id,kopis_id,title,venue_name,starts_on,ends_on,seat_grade_parsed,seat_grade_prices,created_at,updated_at) VALUES(54001,'OCR54001','아이유 콘서트','공연장','2026-09-01','2027-09-30',FALSE,'{}',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))").update();
        when(reader.read(any(), any())).thenReturn(Optional.empty());
    }

    private MockMultipartFile image() { return new MockMultipartFile("image", "ticket.txt", "text/plain", PNG); }

    private String fields(String type, String title) {
        return """
                {"performanceQuery":"%s","sessionStartsAt":"2027-09-12T19:30:00+09:00","seatType":%s,
                 "seatGrade":"VIP","floor":1,"zone":"A","rowNo":5,"seatNumbers":[12],"entryNo":[11],"faceValue":132000}
                """.formatted(title, type == null ? "null" : "\"" + type + "\"");
    }

    @Test
    void matchesCatalogAndNeverCreatesRows() throws Exception {
        int before = jdbc.sql("SELECT COUNT(*) FROM listing").query(Integer.class).single();
        int sessions = jdbc.sql("SELECT COUNT(*) FROM performance_session").query(Integer.class).single();
        when(reader.read(any(), eq("image/png"))).thenReturn(Optional.of(mapper.readTree(fields("RESERVED", "아이유콘서트"))));
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization))
                .andExpect(status().isOk()).andExpect(jsonPath("$.performanceId").value(54001))
                .andExpect(jsonPath("$.performanceTitle").value("아이유 콘서트"))
                .andExpect(jsonPath("$.rowNo").value(5)).andExpect(jsonPath("$.entryNo").isEmpty())
                .andExpect(jsonPath("$.quantity").doesNotExist());
        assertThat(jdbc.sql("SELECT COUNT(*) FROM listing").query(Integer.class).single()).isEqualTo(before);
        assertThat(jdbc.sql("SELECT COUNT(*) FROM performance_session").query(Integer.class).single()).isEqualTo(sessions);
    }

    /**
     * 쉼표가 든 구역은 못 읽은 것으로 친다. 등록이 거부하는 값이라({@code LIST-REG-004})
     * 채워 두면 판매자가 적지도 않은 값 때문에 422를 받는다. 나머지 좌석 값은 그대로 온다.
     */
    @Test
    void dropsZoneContainingComma() throws Exception {
        String withComma = fields("RESERVED", "아이유콘서트").replace("\"zone\":\"A\"", "\"zone\":\"A,B\"");
        when(reader.read(any(), any())).thenReturn(Optional.of(mapper.readTree(withComma)));
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.zone").isEmpty())
                .andExpect(jsonPath("$.floor").value(1))
                .andExpect(jsonPath("$.rowNo").value(5));
    }

    @Test
    void matchesTitleWhenTicketAddsGenreAndCatalogAddsRegion() throws Exception {
        jdbc.sql("UPDATE performance SET title = '인사이드 미 [대전]' WHERE id = 54001").update();
        when(reader.read(any(), any())).thenReturn(Optional.of(mapper.readTree(fields("RESERVED", "뮤지컬 인사이드 미 OCR 테스트용 티켓"))));

        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.performanceId").value(54001))
                .andExpect(jsonPath("$.performanceTitle").value("인사이드 미 [대전]"));
    }

    @Test
    void failedModelReturnsAllNull() throws Exception {
        var response = mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization))
                .andExpect(status().isOk()).andReturn().getResponse();
        var body = mapper.readTree(response.getContentAsString());
        assertThat(body.size()).isEqualTo(11);
        for (var value : body) assertThat(value.isNull()).isTrue();
    }

    @Test
    void unmatchedPerformanceDoesNotApplyTicketFieldsToAnotherPerformance() throws Exception {
        when(reader.read(any(), any())).thenReturn(Optional.of(mapper.readTree(fields("RESERVED", "존재하지않는특별공연zzzzzzzz"))));
        var response = mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization))
                .andExpect(status().isOk()).andReturn().getResponse();
        var body = mapper.readTree(response.getContentAsString());
        assertThat(body.size()).isEqualTo(11);
        for (var value : body) assertThat(value.isNull()).isTrue();
    }

    @Test
    void unknownSeatTypeClearsAllSeatFields() throws Exception {
        when(reader.read(any(), any())).thenReturn(Optional.of(mapper.readTree(fields(null, "아이유 콘서트"))));
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization))
                .andExpect(status().isOk()).andExpect(jsonPath("$.performanceId").value(54001))
                .andExpect(jsonPath("$.seatGrade").isEmpty()).andExpect(jsonPath("$.floor").isEmpty())
                .andExpect(jsonPath("$.zone").isEmpty()).andExpect(jsonPath("$.rowNo").isEmpty())
                .andExpect(jsonPath("$.seatNumbers").isEmpty()).andExpect(jsonPath("$.entryNo").isEmpty());
    }

    @Test
    void standingUsesOnlyEntryNumbers() throws Exception {
        when(reader.read(any(), any())).thenReturn(Optional.of(mapper.readTree(fields("STANDING", "아이유 콘서트"))));
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization))
                .andExpect(status().isOk()).andExpect(jsonPath("$.entryNo[0]").value(11))
                .andExpect(jsonPath("$.floor").isEmpty()).andExpect(jsonPath("$.seatNumbers").isEmpty());
    }

    @Test
    void validatesAuthenticationMultipartAndActualBytes() throws Exception {
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image())).andExpect(status().isUnauthorized());
        mvc.perform(multipart("/api/listings/ocr-autofill").header("Authorization", authorization)).andExpect(status().isBadRequest());
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).file(image()).header("Authorization", authorization)).andExpect(status().isBadRequest());
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).param("unknown", "x").header("Authorization", authorization)).andExpect(status().isBadRequest());
        mvc.perform(multipart("/api/listings/ocr-autofill").file(new MockMultipartFile("image", "fake.png", "image/png", new byte[]{1,2,3}))
                        .header("Authorization", authorization)).andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("IMAGE_TYPE_NOT_ALLOWED"));
        mvc.perform(multipart("/api/listings/ocr-autofill").file(new MockMultipartFile("image", new byte[TicketOcrController.MAX_BYTES + 1]))
                        .header("Authorization", authorization)).andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("IMAGE_TOO_LARGE"));
    }

    @Test
    void sixthCallIsLimitedButAnotherUserCanCall() throws Exception {
        for (int i=0;i<5;i++) mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization)).andExpect(status().isOk());
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", authorization))
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("RATE_LIMITED"));
        mvc.perform(multipart("/api/listings/ocr-autofill").file(image()).header("Authorization", "Bearer " + tokens.issueAccessToken(USERS.incrementAndGet(), Role.USER))).andExpect(status().isOk());
    }
}
