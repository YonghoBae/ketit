package com.getit.listing;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * 매물. 스키마 정본은 docs/erd/getit-erd.md §3.6이고 계약 정본은 docs/api/listing-api.md다.
 *
 * <p><b>이 엔터티는 {@code status}를 쓰지 않는다.</b> 상태 전이는 BE-2가 소유하며
 * {@code MatchingRepository}·{@code ListingStateService}가 조건부 UPDATE로 직접 바꾼다
 * ({@code LIST-STATE-001}, 접점 주석). 여기 세터를 두면 등록·수정 경로에서 상태를 덮어쓸 수
 * 있게 되고, 그 순간 "복귀 경로 여섯 개를 한 곳에 모은다"는 설계가 무너진다. 그래서 읽기만 한다.
 *
 * <p>같은 이유로 {@code reserved_buyer_id}·{@code reserved_until}에도 세터가 없다.
 *
 * <p>{@code status}가 매칭의 JDBC UPDATE로 바뀌면 이 엔터티는 즉시 낡는다. 등록·수정 응답이
 * 해소된 상태를 실어야 하므로({@code listing-api.md} §3 부수 효과 4) 호출자가 매칭 이후
 * {@code EntityManager#refresh}로 다시 읽는다.
 */
@Entity
@Table(name = "listing")
public class Listing extends BaseTimeEntity {

    /** 등록 직후의 상태. 값 목록의 정본은 automatic-purchase-requirements.md §3이다. */
    public static final String STATUS_AVAILABLE = "AVAILABLE";

    public static final String TYPE_NORMAL = "NORMAL";
    public static final String TYPE_DUTCH = "DUTCH";

    public static final String SEAT_TYPE_RESERVED = "RESERVED";
    public static final String SEAT_TYPE_STANDING = "STANDING";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id", nullable = false)
    private Long id;

    @Column(name = "seller_id", nullable = false)
    private Long sellerId;

    /** 공연 축은 회차를 통해 결정된다. {@code performance_id} 컬럼은 존재하지 않는다. */
    @Column(name = "session_id", nullable = false)
    private Long sessionId;

    @Column(name = "type", nullable = false, length = 20)
    private String type;

    @Column(name = "quantity", nullable = false)
    private int quantity;

    @Column(name = "seat_type", nullable = false, length = 20)
    private String seatType;

    @Column(name = "seat_grade", nullable = false, length = 30)
    private String seatGrade;

    @Column(name = "floor")
    private Integer floor;

    @Column(name = "zone", length = 30)
    private String zone;

    @Column(name = "row_no", length = 20)
    private String rowNo;

    /** 스탠딩 입장번호. 지정석은 {@code null}이다 — 한 컬럼의 의미가 좌석유형에 따라 바뀌지 않는다. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "entry_no")
    private List<Integer> entryNo;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "seat_numbers")
    private List<Integer> seatNumbers;

    @Column(name = "seller_attested_adjacent", nullable = false)
    private boolean sellerAttestedAdjacent;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "delivery", nullable = false)
    private List<String> delivery = List.of();

    /** 더치는 {@code null}이고 단가를 항상 계산한다(수식이 곧 이력이다). */
    @Column(name = "price")
    private Integer price;

    @Column(name = "face_value", nullable = false)
    private int faceValue;

    @Column(name = "negotiable", nullable = false)
    private boolean negotiable;

    @Column(name = "description", length = 1000)
    private String description;

    /** 쓰기 소유자는 BE-2다. 위 클래스 주석 참조. */
    @Column(name = "status", nullable = false, length = 30, insertable = false, updatable = false)
    private String status;

    @Column(name = "reserved_buyer_id", insertable = false, updatable = false)
    private Long reservedBuyerId;

    @Column(name = "reserved_until", insertable = false, updatable = false)
    private Instant reservedUntil;

    /** 소프트 삭제(숨김). 쓰기는 {@code S15P21B105-53}이 담당하고 여기서는 읽기만 한다. */
    @Column(name = "deleted_at", insertable = false, updatable = false)
    private Instant deletedAt;

    @Column(name = "permanently_deleted_at", insertable = false, updatable = false)
    private Instant permanentlyDeletedAt;

    @Version
    @Column(name = "version", nullable = false)
    private int version;

    protected Listing() {
    }

    /**
     * 새 매물. {@code status = AVAILABLE}·{@code version = 0}으로 생성한다
     * ({@code LIST-STATE-001}).
     *
     * <p>{@code status}는 DB 기본값이 채운다 — 이 엔터티가 그 컬럼을 쓰지 않기 때문이다.
     */
    public static Listing register(
            Long sellerId,
            Long sessionId,
            String type,
            int quantity,
            String seatType,
            String seatGrade,
            Integer floor,
            String zone,
            String rowNo,
            List<Integer> entryNo,
            List<Integer> seatNumbers,
            boolean sellerAttestedAdjacent,
            List<String> delivery,
            Integer price,
            int faceValue,
            boolean negotiable,
            String description) {

        Listing listing = new Listing();
        listing.sellerId = sellerId;
        listing.sessionId = sessionId;
        listing.type = type;
        listing.quantity = quantity;
        listing.seatType = seatType;
        listing.seatGrade = seatGrade;
        listing.floor = floor;
        listing.zone = zone;
        listing.rowNo = rowNo;
        listing.entryNo = copyOrNull(entryNo);
        listing.seatNumbers = copyOrNull(seatNumbers);
        listing.sellerAttestedAdjacent = sellerAttestedAdjacent;
        listing.delivery = List.copyOf(delivery);
        listing.price = price;
        listing.faceValue = faceValue;
        listing.negotiable = negotiable;
        listing.description = description;
        return listing;
    }

    /**
     * 수정이 확정된 최종 상태를 통째로 적용한다.
     *
     * <p>필드마다 세터를 두지 않는 이유는 좌석유형·매물유형 전환이 <b>여러 컬럼을 함께</b>
     * 바꾸기 때문이다({@code listing-api.md} §3 PATCH 부수 효과 6·7). 옛 유형 전용 컬럼을
     * 비우는 일을 호출자가 잊을 수 있는 모양으로 두지 않는다.
     */
    public void apply(
            String type,
            int quantity,
            String seatType,
            String seatGrade,
            Integer floor,
            String zone,
            String rowNo,
            List<Integer> entryNo,
            List<Integer> seatNumbers,
            boolean sellerAttestedAdjacent,
            List<String> delivery,
            Integer price,
            int faceValue,
            boolean negotiable,
            String description) {

        this.type = type;
        this.quantity = quantity;
        this.seatType = seatType;
        this.seatGrade = seatGrade;
        this.floor = floor;
        this.zone = zone;
        this.rowNo = rowNo;
        this.entryNo = copyOrNull(entryNo);
        this.seatNumbers = copyOrNull(seatNumbers);
        this.sellerAttestedAdjacent = sellerAttestedAdjacent;
        this.delivery = List.copyOf(delivery);
        this.price = price;
        this.faceValue = faceValue;
        this.negotiable = negotiable;
        this.description = description;
    }

    /**
     * {@code description}만 바꾼다. 상태 검사도 매칭 재실행도 없는 경로이며 {@code version}은
     * 낙관적 잠금이 올린다({@code LIST-STATE-002} 예외).
     */
    public void changeDescription(String description) {
        this.description = description;
    }

    public boolean isDutch() {
        return TYPE_DUTCH.equals(type);
    }

    public boolean isAvailable() {
        return STATUS_AVAILABLE.equals(status);
    }

    public boolean isHidden() {
        return deletedAt != null;
    }

    private static List<Integer> copyOrNull(List<Integer> values) {
        return values == null ? null : List.copyOf(values);
    }

    public Long getId() {
        return id;
    }

    public Long getSellerId() {
        return sellerId;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public String getType() {
        return type;
    }

    public int getQuantity() {
        return quantity;
    }

    public String getSeatType() {
        return seatType;
    }

    public String getSeatGrade() {
        return seatGrade;
    }

    public Integer getFloor() {
        return floor;
    }

    public String getZone() {
        return zone;
    }

    public String getRowNo() {
        return rowNo;
    }

    public List<Integer> getEntryNo() {
        return entryNo;
    }

    public List<Integer> getSeatNumbers() {
        return seatNumbers;
    }

    public boolean isSellerAttestedAdjacent() {
        return sellerAttestedAdjacent;
    }

    public List<String> getDelivery() {
        return delivery;
    }

    public Integer getPrice() {
        return price;
    }

    public int getFaceValue() {
        return faceValue;
    }

    public boolean isNegotiable() {
        return negotiable;
    }

    public String getDescription() {
        return description;
    }

    public String getStatus() {
        return status;
    }

    public Long getReservedBuyerId() {
        return reservedBuyerId;
    }

    public Instant getReservedUntil() {
        return reservedUntil;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }

    public Instant getPermanentlyDeletedAt() {
        return permanentlyDeletedAt;
    }

    public int getVersion() {
        return version;
    }
}
