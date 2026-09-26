package com.getit.performance;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * KOPIS에서 매일 밤 적재한 공연 마스터. 스키마 정본은 docs/erd/getit-erd.md §3.2다.
 *
 * <p>이 엔터티는 <b>적재 배치만 쓴다</b>. 사용자 요청 경로에서는 읽기만 하며 KOPIS를 동기 호출하지
 * 않는다(`PERF-BATCH-001`·`PERF-BATCH-002`). 그래서 {@code version}을 두지 않는다 —
 * 사용자가 수정하는 리소스가 아니라 낙관적 잠금 대상 다섯에 들지 않는다(trade-api.md §1.4).
 */
@Entity
@Table(name = "performance")
public class Performance extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id", nullable = false)
    private Long id;

    /** 야간 적재의 멱등 키. 사용자 응답에 나가지 않는다(§3.2 비노출). */
    @Column(name = "kopis_id", nullable = false, length = 32)
    private String kopisId;

    @Column(name = "title", nullable = false, length = 255)
    private String title;

    @Column(name = "genre", length = 50)
    private String genre;

    @Column(name = "venue_name", length = 255)
    private String venueName;

    /** KOPIS {@code prfcast}. 검색어가 대조한다({@code SRCH-FLT-009}). 없으면 NULL. */
    @Column(name = "cast_names", length = 1000)
    private String castNames;

    /** KOPIS {@code prfage}를 개월로 푼 관람 하한. 관람연령 필터가 쓴다({@code SRCH-FLT-013}). 못 풀면 NULL. */
    @Column(name = "min_age_months")
    private Integer minAgeMonths;

    @Column(name = "poster_url", length = 512)
    private String posterUrl;

    @Column(name = "starts_on", nullable = false)
    private LocalDate startsOn;

    @Column(name = "ends_on", nullable = false)
    private LocalDate endsOn;

    /**
     * 공연장 총 객석수 참고값. KOPIS가 주지 않으면 NULL이다.
     *
     * <p><b>좌석 선택·잔여좌석·연석 판정의 근거로 쓰지 않는다</b>({@code PERF-VERIFY-002}).
     * 총 객석수 하나로는 좌석을 특정할 수 없고, 층·구역·열·좌석번호는 전부 판매자 입력이다.
     */
    @Column(name = "seat_scale")
    private Integer seatScale;

    /**
     * {@code pcseguidance} 파싱 성공 여부.
     *
     * <p>적재가 안 된 공연과 적재는 됐으나 파싱에 실패한 공연을 구분하는 명시적 불리언이다.
     * TRUE면 {@link #seatGradePrices}에 쌍이 1개 이상, FALSE면 정확히 비어 있으며
     * 두 값은 항상 같은 트랜잭션에서 함께 갱신한다({@code PERF-PRICE-003}).
     */
    @Column(name = "seat_grade_parsed", nullable = false)
    private boolean seatGradeParsed;

    /** {@code {등급: 장당 정가}} 맵. 파싱 실패면 비어 있고 판매자가 정가를 직접 입력한다. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "seat_grade_prices", nullable = false, columnDefinition = "json")
    private Map<String, Integer> seatGradePrices = Map.of();

    @Column(name = "last_synced_at")
    private Instant lastSyncedAt;

    protected Performance() {
    }

    public static Performance create(
            String kopisId,
            String title,
            String genre,
            String venueName,
            String posterUrl,
            LocalDate startsOn,
            LocalDate endsOn,
            Integer seatScale,
            boolean seatGradeParsed,
            Map<String, Integer> seatGradePrices,
            String castNames,
            Integer minAgeMonths,
            Instant syncedAt) {
        Performance performance = new Performance();
        performance.kopisId = kopisId;
        performance.applySync(
                title,
                genre,
                venueName,
                posterUrl,
                startsOn,
                endsOn,
                seatScale,
                seatGradeParsed,
                seatGradePrices,
                castNames,
                minAgeMonths,
                syncedAt);
        return performance;
    }

    /** KOPIS 적재 대상 필드를 한 트랜잭션에서 함께 갱신한다. */
    public void applySync(
            String title,
            String genre,
            String venueName,
            String posterUrl,
            LocalDate startsOn,
            LocalDate endsOn,
            Integer seatScale,
            boolean seatGradeParsed,
            Map<String, Integer> seatGradePrices,
            String castNames,
            Integer minAgeMonths,
            Instant syncedAt) {
        this.title = title;
        this.genre = genre;
        this.venueName = venueName;
        this.castNames = castNames;
        this.minAgeMonths = minAgeMonths;
        this.posterUrl = posterUrl;
        this.startsOn = startsOn;
        this.endsOn = endsOn;
        this.seatScale = seatScale;
        this.seatGradeParsed = seatGradeParsed;
        this.seatGradePrices = seatGradeParsed ? Map.copyOf(seatGradePrices) : Map.of();
        this.lastSyncedAt = syncedAt;
    }

    public Long getId() {
        return id;
    }

    public String getKopisId() {
        return kopisId;
    }

    public String getTitle() {
        return title;
    }

    public String getGenre() {
        return genre;
    }

    public String getVenueName() {
        return venueName;
    }

    public String getCastNames() {
        return castNames;
    }

    public Integer getMinAgeMonths() {
        return minAgeMonths;
    }

    public String getPosterUrl() {
        return posterUrl;
    }

    public LocalDate getStartsOn() {
        return startsOn;
    }

    public LocalDate getEndsOn() {
        return endsOn;
    }

    public Integer getSeatScale() {
        return seatScale;
    }

    public boolean isSeatGradeParsed() {
        return seatGradeParsed;
    }

    /**
     * 등급별 정가. {@link #seatGradeParsed}가 false면 항상 빈 맵이다.
     *
     * <p>DB 기본값이 {@code '{}'}라 null이 될 수 없지만, 파싱 실패와 미적재를 같은 빈 맵으로
     * 보이게 하려고 방어적으로 한 번 더 막는다.
     */
    public Map<String, Integer> getSeatGradePrices() {
        return seatGradePrices == null ? Map.of() : Map.copyOf(seatGradePrices);
    }

    public Instant getLastSyncedAt() {
        return lastSyncedAt;
    }
}
