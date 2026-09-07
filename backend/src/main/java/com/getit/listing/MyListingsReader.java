package com.getit.listing;

import com.getit.common.error.ApiException;
import com.getit.common.error.FieldErrorItem;
import com.getit.common.page.Cursor;
import com.getit.common.page.CursorCodec;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.security.CurrentUserProvider;
import com.getit.common.time.Kst;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class MyListingsReader {
    private final JdbcClient jdbc;
    private final CurrentUserProvider user;
    private final CursorCodec cursors;
    private final ObjectMapper mapper;
    public MyListingsReader(JdbcClient jdbc,CurrentUserProvider user,CursorCodec cursors,ObjectMapper mapper) { this.jdbc=jdbc; this.user=user; this.cursors=cursors; this.mapper=mapper; }

    @Transactional(readOnly=true)
    public Page read(String status,String deleted,CursorPageRequest page) {
        if(status!=null && !Set.of("AVAILABLE","RESERVED","PAYMENT_PENDING","SUSPENDED_BY_POLICY","SOLD").contains(status)) throw invalid("status");
        if(deleted!=null && !Set.of("true","false").contains(deleted)) throw invalid("deleted");
        Instant now=Instant.now();
        String sql="""
                SELECT l.*,p.id performance_id,p.title performance_title,s.starts_at,
                 CASE WHEN l.type='NORMAL' THEN l.price ELSE GREATEST(d.floor_price,d.start_price-d.step_amount*FLOOR(GREATEST(0,TIMESTAMPDIFF(SECOND,d.started_at,:now))/(d.step_interval_min*60))) END unit_price
                FROM listing l JOIN performance_session s ON s.id=l.session_id JOIN performance p ON p.id=s.performance_id
                LEFT JOIN listing_dutch d ON d.listing_id=l.id
                WHERE l.seller_id=:user AND l.permanently_deleted_at IS NULL
                """;
        if(status!=null) sql+=" AND l.status=:status";
        if(deleted!=null) sql+=Boolean.parseBoolean(deleted)?" AND l.deleted_at IS NOT NULL":" AND l.deleted_at IS NULL";
        if(page.hasCursor()) sql+=" AND (l.created_at<:created OR (l.created_at=:created AND l.id<:cursorId))";
        sql+=" ORDER BY l.created_at DESC,l.id DESC LIMIT :limit";
        var query=jdbc.sql(sql).param("user",user.requireUserId()).param("now",java.sql.Timestamp.from(now)).param("limit",page.fetchSize());
        if(status!=null) query.param("status",status);
        if(page.hasCursor()) query.param("created",java.sql.Timestamp.from(page.cursor().createdAt())).param("cursorId",page.cursor().id());
        List<Item> all=query.query((rs,n)->new Item(rs.getLong("id"),rs.getLong("performance_id"),rs.getString("performance_title"),
                Kst.at(rs.getTimestamp("starts_at").toInstant()),rs.getString("type"),rs.getInt("quantity"),rs.getString("seat_type"),rs.getString("seat_grade"),
                rs.getInt("face_value"),rs.getInt("unit_price"),ListingPricing.discountRate(rs.getInt("face_value"),rs.getInt("unit_price")),
                List.of(mapper.readValue(rs.getString("delivery"),String[].class)),rs.getString("status"),time(rs.getTimestamp("deleted_at")),
                rs.getObject("reserved_buyer_id",Long.class),time(rs.getTimestamp("reserved_until")),rs.getInt("version"),time(rs.getTimestamp("created_at")))).list();
        boolean hasNext=all.size()>page.limit();
        List<Item> items=hasNext?all.subList(0,page.limit()):all;
        Item last=items.isEmpty()?null:items.getLast();
        String next=hasNext?cursors.encode(new Cursor(last.createdAt().toInstant(),last.listingId())):null;
        return new Page(items,next,Kst.at(now));
    }

    private static OffsetDateTime time(java.sql.Timestamp value) { return value==null?null:Kst.at(value.toInstant()); }
    private static ApiException invalid(String field) { return ApiException.validation(List.of(new FieldErrorItem(field,"INVALID_VALUE","허용된 값을 입력해 주세요."))); }
    public record Page(List<Item> items,String nextCursor,OffsetDateTime pricedAt) { }
    public record Item(Long listingId,Long performanceId,String performanceTitle,OffsetDateTime sessionStartsAt,String type,int quantity,String seatType,String seatGrade,
            int faceValue,int currentUnitPrice,int discountRate,List<String> delivery,String status,OffsetDateTime deletedAt,Long reservedBuyerId,OffsetDateTime reservedUntil,int version,OffsetDateTime createdAt) { }
}
