package com.getit.account;

import com.getit.account.SellerViolationReader.ViolationRow;
import com.getit.account.dto.PointTransactionItem;
import com.getit.account.dto.PointTransactionListResponse;
import com.getit.account.dto.ViolationItem;
import com.getit.account.dto.ViolationListResponse;
import com.getit.common.error.ApiException;
import com.getit.common.error.ErrorCode;
import com.getit.common.page.Cursor;
import com.getit.common.page.CursorCodec;
import com.getit.common.page.CursorPageRequest;
import com.getit.common.security.AuthPrincipal;
import com.getit.common.security.CurrentUserProvider;
import com.getit.common.time.Kst;
import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 본인 이력 읽기 둘 — 판매자 위반 기록(§6)과 포인트 원장(§8).
 *
 * <p>둘 다 <b>읽기 전용이다.</b> 위반 기록을 만드는 것은 분쟁 판정
 * ({@link com.getit.contract.SellerSanctionService}), 포인트 원장을 쓰는 것은 주문 취소·구매
 * 경로({@code ESCROW-PT-003}·{@code ESCROW-PT-005})다. 조회는 어떤 상태도 바꾸지 않는다.
 */
@Service
public class AccountHistoryService {

    private final SellerViolationReader violationReader;
    private final PointTransactionRepository pointTransactionRepository;
    private final UserRepository userRepository;
    private final CurrentUserProvider currentUserProvider;
    private final CursorCodec cursorCodec;

    public AccountHistoryService(
            SellerViolationReader violationReader,
            PointTransactionRepository pointTransactionRepository,
            UserRepository userRepository,
            CurrentUserProvider currentUserProvider,
            CursorCodec cursorCodec) {
        this.violationReader = violationReader;
        this.pointTransactionRepository = pointTransactionRepository;
        this.userRepository = userRepository;
        this.currentUserProvider = currentUserProvider;
        this.cursorCodec = cursorCodec;
    }

    /**
     * 위반 기록. <b>본인과 {@code ADMIN}만 읽는다</b>({@code ACC-SANCT-005}). 제3자는 403이다.
     *
     * <p>여기서는 {@code ADMIN} 통과가 계약이다 — §6이 액터를 "본인 또는 ADMIN"으로 규정한다.
     * 읽기 경로라 열람이 상태를 바꾸지 않는다는 점이 인증·리뷰 쓰기 경로와 다르다.
     */
    @Transactional(readOnly = true)
    public ViolationListResponse violationsOf(Long sellerId, CursorPageRequest page) {
        AuthPrincipal principal = currentUserProvider.require();
        if (!principal.isAdmin() && !principal.userId().equals(sellerId)) {
            throw ApiException.of(ErrorCode.FORBIDDEN);
        }
        User seller = userRepository.findById(sellerId).orElseThrow(ProfileErrors::userNotFound);

        List<ViolationRow> found =
                violationReader.findPage(sellerId, page.cursor(), page.fetchSize());
        boolean hasNext = found.size() > page.limit();
        List<ViolationRow> rows = hasNext ? found.subList(0, page.limit()) : found;

        String nextCursor = null;
        if (hasNext) {
            ViolationRow last = rows.get(rows.size() - 1);
            nextCursor = cursorCodec.encode(new Cursor(last.createdAt(), last.id()));
        }
        return new ViolationListResponse(
                rows.stream().map(ViolationItem::of).toList(),
                nextCursor,
                hasNext,
                seller.getSellerStatus(),
                Kst.at(seller.getSellSuspendedUntil()));
    }

    /**
     * 포인트 원장. 잔액 자체는 {@code GET /api/users/me}의 {@code pointBalance}가 준다 —
     * 여기서 합계를 다시 계산하지 않는다.
     */
    @Transactional(readOnly = true)
    public PointTransactionListResponse pointsOfMe(CursorPageRequest page) {
        Long userId = currentUserProvider.requireUserId();
        Cursor cursor = page.cursor();

        List<PointTransaction> found = pointTransactionRepository.findPage(
                userId,
                cursor == null ? null : cursor.createdAt(),
                cursor == null ? null : cursor.id(),
                Limit.of(page.fetchSize()));

        boolean hasNext = found.size() > page.limit();
        List<PointTransaction> rows = hasNext ? found.subList(0, page.limit()) : found;

        String nextCursor = null;
        if (hasNext) {
            PointTransaction last = rows.get(rows.size() - 1);
            nextCursor = cursorCodec.encode(new Cursor(last.getCreatedAt(), last.getId()));
        }
        return new PointTransactionListResponse(
                rows.stream().map(PointTransactionItem::of).toList(), nextCursor, hasNext);
    }
}
