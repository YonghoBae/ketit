package com.getit.dispute;

import com.getit.common.jpa.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

/**
 * 분쟁. 스키마 정본은 docs/erd/getit-erd.md §3.16이다.
 *
 * <p><b>주문당 분쟁은 이력을 통틀어 하나다</b>({@code ESCROW-DISPUTE-004}). {@code RESOLVED}된
 * 뒤에도 같은 주문에 새 분쟁을 열 수 없고, 판정을 뒤집는 경로도 만들지 않는다. 뒤집을 수
 * 있으면 정산과 환불이 언제 확정되는지가 영원히 정해지지 않는다.
 *
 * <p>제기자 컬럼이 없다. 분쟁은 구매자만 열 수 있고 그 구매자는 {@code order.buyer_id}이므로
 * 여기 다시 적으면 두 값이 갈라질 자리가 생긴다.
 *
 * <p>판정 메모는 판정 근거를 사후 감사할 수 있도록 저장하며 관리자에게만 노출한다.
 */
@Entity
@Table(name = "dispute")
public class Dispute extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private DisputeReason reason;

    @Column(nullable = false, length = 1000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DisputeStatus status;

    /** {@code RESOLVED}일 때만 non-null이다(ERD §4.5의 불변식). */
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private DisputeResolution resolution;

    @Column(name = "resolution_note", length = 500)
    private String resolutionNote;

    /** 판정한 관리자. {@code ADMIN} 응답에만 노출한다. */
    @Column(name = "resolved_by")
    private Long resolvedBy;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    @Version
    private int version;

    protected Dispute() {
    }

    public static Dispute open(Long orderId, DisputeReason reason, String description) {
        Dispute dispute = new Dispute();
        dispute.orderId = orderId;
        dispute.reason = reason;
        dispute.description = description;
        dispute.status = DisputeStatus.OPEN;
        return dispute;
    }

    public void resolve(DisputeResolution resolution, String note, Long adminId, Instant now) {
        this.resolution = resolution;
        this.resolutionNote = note;
        this.resolvedBy = adminId;
        this.resolvedAt = now;
        this.status = DisputeStatus.RESOLVED;
    }

    public boolean isOpen() {
        return status == DisputeStatus.OPEN;
    }

    public Long getId() {
        return id;
    }

    public Long getOrderId() {
        return orderId;
    }

    public DisputeReason getReason() {
        return reason;
    }

    public String getDescription() {
        return description;
    }

    public DisputeStatus getStatus() {
        return status;
    }

    public DisputeResolution getResolution() {
        return resolution;
    }

    public String getResolutionNote() {
        return resolutionNote;
    }

    public Long getResolvedBy() {
        return resolvedBy;
    }

    public Instant getResolvedAt() {
        return resolvedAt;
    }

    public int getVersion() {
        return version;
    }
}
