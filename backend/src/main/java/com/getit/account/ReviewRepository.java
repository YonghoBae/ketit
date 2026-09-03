package com.getit.account;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * {@code review} 저장소.
 */
public interface ReviewRepository extends JpaRepository<Review, Long> {

    boolean existsByOrderId(Long orderId);

    long countBySellerId(Long sellerId);

    /**
     * 그 판매자가 받은 전체 점수의 평균. <b>증분이 아니라 전체 재계산이다</b>
     * ({@code ACC-REV-005}).
     *
     * @return 리뷰가 하나도 없으면 {@code null} — 0.0이 아니다({@code ACC-REV-006})
     */
    @Query("select avg(r.score) from Review r where r.sellerId = :sellerId")
    Double averageScoreOf(@Param("sellerId") Long sellerId);

    /**
     * 공개 목록 한 페이지. 정렬은 {@code created_at DESC, id DESC}이고 커서는 그 축을 따른다
     * ({@code ix_review_seller}).
     *
     * <p>닉네임을 조인해서 함께 읽는다 — 행마다 회원을 다시 조회하면 N+1이다.
     */
    @Query("""
            select new com.getit.account.ReviewRow(r.id, u.nickname, r.score, r.comment, r.createdAt)
            from Review r
            join User u on u.id = r.reviewerId
            where r.sellerId = :sellerId
              and (
                    :cursorCreatedAt is null
                 or r.createdAt < :cursorCreatedAt
                 or (r.createdAt = :cursorCreatedAt and r.id < :cursorId)
              )
            order by r.createdAt desc, r.id desc
            """)
    List<ReviewRow> findPage(
            @Param("sellerId") Long sellerId,
            @Param("cursorCreatedAt") Instant cursorCreatedAt,
            @Param("cursorId") Long cursorId,
            Limit limit);
}
