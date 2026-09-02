import { Link } from "react-router";
import {
  CheckCircleIcon,
  HeartIcon,
  HomeIcon,
  MessageIcon,
  ShieldIcon,
  SlidersIcon,
  UserIcon,
  BellIcon,
} from "../../AppShell/icons";
import {
  BackendPendingButton,
  ClockIcon,
  MenuGroup,
  MenuItem,
  cardClass,
} from "../../features/my/ui";
import {
  notificationSettings,
  reviewCount,
  settlementAccount,
  sellerStatusLabel,
  userProfile,
  won,
} from "../../data/mockData";
import { useStore } from "../../data/store";

/**
 * 리스트 행의 우측 값은 11px 한 줄이다 — 원본은 `서울 강남구 테헤란로 ›`,
 * `국민 4821 / 현대 4921 ›`처럼 짧게 줄여 적는다. 데이터는 그대로 두고
 * **표시만** 줄인다.
 */
const shortAddress = (address: string) =>
  address.split(' ').slice(0, 3).join(' ').replace('특별시', '').replace('광역시', '')

const tail4 = (masked: string) => masked.match(/(\d{4})\s*$/)?.[1] ?? ''

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 text-center">
      <dt className="text-xs font-semibold text-ink-secondary">{label}</dt>
      <dd
        className={`mt-0.5 text-sm font-bold ${accent ? "text-green-deep" : "text-ink"}`}
      >
        {value}
      </dd>
    </div>
  );
}

function SummaryBlock({
  title,
  to,
  total,
  cells,
}: {
  title: string;
  to: string;
  total: string;
  cells: { label: string; value: number; highlight?: boolean }[];
}) {
  // 원본 `.kream-section-block`: 제목 줄은 카드 **바깥 위**, 카드 안은 배경 없는 세 칸.
  return (
    <Link to={to} className="block">
      <div className="mb-2 flex items-center justify-between px-0.5">
        <strong className="text-sm font-bold text-ink">{title}</strong>
        <span className="text-xs text-ink-secondary">{total} ›</span>
      </div>
      <div
        data-testid={`summary-card-${to}`}
        className={`${cardClass} grid grid-cols-3`}
      >
        {cells.map((c) => (
          <div key={c.label} className="min-w-0 text-center">
            <span className="block truncate text-xs font-semibold text-ink-secondary">
              {c.label}
            </span>
            <strong
              className={`mt-1 block text-base font-bold ${
                c.highlight ? "text-green-deep" : "text-ink"
              }`}
            >
              {c.value}
            </strong>
          </div>
        ))}
      </div>
    </Link>
  );
}

/**
 * 원본 `seller-auction` 5195. MY 홈이자 나머지 10개 화면의 진입점.
 * 요약 숫자는 전부 store 배열에서 계산한다 — 원본이 하드코딩한 값과
 * 다르면(구매확정 리뷰 14 → 12, 정산 완료 1 → 0) 실제 데이터가 이긴다.
 */
export default function MyHomePage() {
  const {
    orders,
    agents,
    wishlist,
    recentlyViewed,
    sellerListings,
    addresses,
    paymentMethods,
  } = useStore();

  const watchingAgents = agents.filter((a) => a.status === "ACTIVE").length;
  const inEscrow = orders.filter(
    (o) => o.status === "PAID" || o.status === "TICKET_SENT",
  ).length;
  const confirmed = orders.filter((o) => o.status === "CONFIRMED").length;
  // 구매 내역 화면의 `전체` 탭이 주문 + 예약구매 전부를 싣는다 — 같은 수를 쓴다.
  const purchaseTotal = orders.length + agents.length;

  const dutch = sellerListings.filter((l) => l.kind === "DUTCH").length;
  const normal = sellerListings.filter((l) => l.kind === "NORMAL").length;
  const settled = sellerListings.filter((l) => l.status === "SOLD").length;

  const notificationsOn = notificationSettings.filter(
    (n) => n.defaultOn,
  ).length;
  const escrowOrder = orders[0];

  // 원본 `국민 4821 / 현대 4921` 꼴. 카드 뒤 4자리만 — 원문은 어디에도 없다.
  const card = paymentMethods[0];
  const paymentSummary = [
    `${settlementAccount.bank.replace(/^KB|은행$/g, "")} ${tail4(settlementAccount.shortLabel)}`,
    card && `${card.brand.split(" ")[0]} ${tail4(card.label)}`,
  ]
    .filter(Boolean)
    .join(" / ");

  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">MY</h1>

      <section className={`${cardClass} flex gap-3`}>
        <span
          aria-hidden="true"
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-pill bg-ink text-lg font-bold text-surface"
        >
          {userProfile.initials}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-base font-bold text-ink">
              {userProfile.name}
            </strong>
            {/* 원본은 이 배지도 후기 화면 링크였지만 44px 타겟이 될 수 없어 표시로만 둔다.
                후기 화면은 아래 `12개 보기`와 메뉴 두 줄로 여전히 닿는다. */}
            <span className="rounded-pill border border-green-line bg-green-soft px-2 py-0.5 text-xs font-bold text-green-deep">
              신뢰점수 ★ {userProfile.trustScore}
            </span>
          </div>
          <p className="truncate text-xs text-ink-secondary">
            {userProfile.email} · {userProfile.verifiedLabel}
          </p>
          <div className="mt-1 flex gap-2">
            <Link
              to="/my/profile"
              className="flex min-h-[44px] items-center justify-center rounded-pill border border-line-subtle bg-surface px-4 text-sm font-semibold text-ink"
            >
              프로필 관리
            </Link>
            <Link
              to="/my/wishlist"
              className="flex min-h-[44px] items-center justify-center rounded-pill border border-line-subtle bg-surface px-4 text-sm font-semibold text-ink"
            >
              관심 티켓 {wishlist.length}
            </Link>
          </div>
        </div>
      </section>

      <dl className={`${cardClass} grid grid-cols-3 divide-x divide-line`}>
        <Stat
          label="판매자 상태"
          value={sellerStatusLabel[userProfile.sellerStatus]}
          accent
        />
        <Stat label="판매자 취소" value={userProfile.sellerCancelLabel} />
        <div className="min-w-0 text-center">
          <dt className="text-xs font-semibold text-ink-secondary">
            구매확정 리뷰
          </dt>
          <dd className="text-sm font-bold text-ink">
            <Link
              to="/my/reviews"
              className="flex min-h-[44px] items-center justify-center px-1 text-green-deep"
            >
              {reviewCount}개 보기 ›
            </Link>
          </dd>
        </div>
      </dl>

      <SummaryBlock
        title="구매 내역"
        to="/my/purchases"
        total={`전체 ${purchaseTotal}건`}
        cells={[
          { label: "예약구매 대기", value: watchingAgents },
          { label: "에스크로 보관", value: inEscrow, highlight: inEscrow > 0 },
          { label: "구매확정", value: confirmed },
        ]}
      />

      <SummaryBlock
        title="판매 내역"
        to="/my/sales"
        total={`전체 ${sellerListings.length}건`}
        cells={[
          { label: "역경매 진행", value: dutch, highlight: dutch > 0 },
          { label: "일반 판매 중", value: normal },
          { label: "정산 완료", value: settled },
        ]}
      />

      <MenuGroup title="나의 거래 & 자산 관리">
        <MenuItem
          icon={<HeartIcon />}
          label="관심 티켓 목록"
          value={`${wishlist.length}개 티켓 찜함`}
          to="/my/wishlist"
        />
        {escrowOrder && (
          <MenuItem
            icon={<ShieldIcon />}
            label="GETIT 페이 보관 자산"
            value={`${won(userProfile.payBalance)} (${userProfile.payAccountLabel})`}
            to={`/trade/${escrowOrder.id}`}
          />
        )}
        <MenuItem
          icon={<ClockIcon />}
          label="최근 본 티켓"
          value={`${recentlyViewed.length}개 티켓`}
          to="/my/recent"
        />
      </MenuGroup>

      <MenuGroup title="신뢰 등급 및 거래 후기">
        <MenuItem
          icon={<UserIcon />}
          label="GETIT 레벨"
          // 원본 `GETIT Lv.42 (클린 거래자)` — 등급명 뒤 괄호 부연은 후기 화면 몫이다.
          value={`${userProfile.level} (${userProfile.levelTitle.split(" (")[0]})`}
          accent
          to="/my/reviews"
        />
        <MenuItem
          icon={<CheckCircleIcon />}
          label="받은 거래 후기"
          value={`${reviewCount}개 후기 보기`}
          to="/my/reviews"
        />
      </MenuGroup>

      <MenuGroup title="내 정보 & 설정">
        <MenuItem
          icon={<HomeIcon />}
          label="주소록 관리"
          value={
            addresses[0] ? shortAddress(addresses[0].address) : "등록된 배송지 없음"
          }
          to="/my/addresses"
        />
        <MenuItem
          icon={<SlidersIcon />}
          label="결제 정보 & 정산 계좌"
          value={paymentSummary}
          to="/my/payments"
        />
        <MenuItem
          icon={<BellIcon />}
          label="알림 설정"
          value={`${notificationsOn}개 알림 ON`}
          to="/my/notifications"
        />
        <MenuItem
          icon={<MessageIcon />}
          label="고객센터 & 공지사항"
          value="1:1 문의"
          to="/my/support"
        />
      </MenuGroup>

      {/* 원본 seller-auction 하단 두 줄. 둘 다 로그인 세션이 있어야 뜻이 생기는
          동작이라 지금은 왜 못 하는지 말한다 — 조용히 아무 일도 안 하지 않는다. */}
      <MenuGroup title="계정">
        <BackendPendingButton
          label="계정 관리 ›"
          note="계정 관리 화면은 로그인·회원 API가 붙는 단계에서 열려요. 지금 프로토타입에는 계정 서버가 없습니다."
        />
        <BackendPendingButton
          label="로그아웃"
          note="로그아웃하려면 로그인 세션이 있어야 해요. 지금 프로토타입은 목업 데이터로만 돌아 로그인 상태 자체가 없습니다."
        />
      </MenuGroup>
    </div>
  );
}
