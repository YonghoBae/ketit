package com.getit.account;

import com.getit.common.jpa.BaseCreatedAtEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 주문 1건에 대한 판매자 평가. 스키마 정본은 docs/erd/getit-erd.md §3.25다.
 *
 * <p><b>수정·삭제가 없다</b>({@code ACC-REV-004}). 그래서 {@code version}도
 * {@code updated_at}도 없고 세터도 없다. 주문당 1건은 {@code ux_review_order}가 강제한다
 * ({@code ACC-REV-001}).
 *
 * <p>{@code seller_id}는 {@code order}가 아니라 {@code listing.seller_id}에서 온다 — 주문은
 * 구매자만 직접 들고 있다. 저장 시점에 판정해 여기 못박아 둔다.
 */
@Entity
@Table(name = "review")
public class Review extends BaseCreatedAtEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    @Column(name = "reviewer_id", nullable = false)
    private Long reviewerId;

    @Column(name = "seller_id", nullable = false)
    private Long sellerId;

    /** 1~5 정수. 애플리케이션이 검증한다({@code ACC-REV-003}). */
    @Column(nullable = false)
    private int score;

    /** 생략 가능. 없으면 NULL이며 공개 응답에도 {@code null}로 나간다. */
    @Column(length = 1000)
    private String comment;

    protected Review() {
    }

    private Review(Long orderId, Long reviewerId, Long sellerId, int score, String comment) {
        this.orderId = orderId;
        this.reviewerId = reviewerId;
        this.sellerId = sellerId;
        this.score = score;
        this.comment = comment;
    }

    public static Review write(
            Long orderId, Long reviewerId, Long sellerId, int score, String comment) {
        return new Review(orderId, reviewerId, sellerId, score, comment);
    }

    public Long getId() {
        return id;
    }

    public Long getOrderId() {
        return orderId;
    }

    public Long getSellerId() {
        return sellerId;
    }

    public int getScore() {
        return score;
    }

    public String getComment() {
        return comment;
    }
}
