import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { won } from "../../data/mockData";
import { IconCircle, SegmentControl } from "../../ui";
import { ClockIcon, ShieldIcon } from "../../AppShell/icons";

export { IconCircle, ClockIcon };

/** 원본 `.settings-card` 공통 표면. */
export const cardClass = "rounded-md bg-surface p-4 shadow-sm";

/**
 * 원본 `.badge-auction`(더치) / `.badge-safe`(안전결제) / 무배지(직접 수령).
 * 색도 선행 심볼도 배지 문구에서 파생한다 — 목록마다 다시 정하면 갈라진다.
 * 원본에서 `직접 수령`은 판 없는 보조 텍스트다(pill은 상태 표시 전용).
 */
export function Badge({ label }: { label: string }) {
  if (label === "직접 수령") {
    return <span className="text-xs font-bold text-ink-secondary">{label}</span>;
  }
  const dropping = label === "실시간 인하 중";
  const paused = label.endsWith("일시정지");
  const Symbol = dropping || paused ? ClockIcon : ShieldIcon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-semibold ${
        dropping
          ? "bg-orange-soft text-ink"
          : paused
            ? "bg-soft text-ink-secondary"
            : "bg-green-soft text-green-deep"
      }`}
    >
      <Symbol className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}

export type DealCardProps = {
  poster: string;
  title: string;
  badge: string;
  /** 배지 줄 오른쪽 (하트 버튼 · 상태 어휘). */
  aside?: ReactNode;
  price: number;
  /** 있으면 원본 더치 표기(현재가 + 다음 인하가)로 그린다. */
  nextPrice?: number;
  sub?: string;
  to?: string;
};

/**
 * 원본 `.kream-deal-card`. wishlist · recent-viewed · purchase-history ·
 * sales-history 네 목록이 같은 줄 모양을 쓴다.
 */
export function DealCard({
  poster,
  title,
  badge,
  aside,
  price,
  nextPrice,
  sub,
  to,
}: DealCardProps) {
  return (
    <article className="relative flex gap-3 rounded-md bg-surface p-3 shadow-sm transition-shadow hover:shadow-md">
      <img
        src={poster}
        alt=""
        width={320}
        height={440}
        className="aspect-[2/3] w-[68px] shrink-0 self-start rounded-sm object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {/* 원본 `.kream-badge-row`는 gap 6px로 붙여 놓는다 — 상태 문구는 배지 바로
            옆이고, 카드 끝으로 밀리는 건 `margin-left:auto`를 가진 하트뿐이다. */}
        <div className="flex items-center gap-1.5">
          <Badge label={badge} />
          {/* 누를 수 있는 aside(하트·삭제)는 스스로 `relative z-10 ml-auto`를 진다 —
              아래 제목 링크의 stretched ::before 위로 떠야 눌리고, 카드 끝으로 밀린다. */}
          {aside}
        </div>
        {/* 제목 링크가 카드 전체를 덮는다(stretched link) — 하트 버튼을 링크 안에
            중첩하지 않으면서 링크 이름은 제목 하나로 유지하기 위한 것이다. */}
        <h3 className="truncate text-sm font-bold text-ink">
          {to ? (
            <Link
              to={to}
              className="before:absolute before:inset-0 before:rounded-md"
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </h3>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
          <div>
            {nextPrice !== undefined && (
              <span className="block text-xs text-ink-secondary">현재가</span>
            )}
            <strong className="text-base font-bold text-ink">
              {won(price)}
            </strong>
          </div>
          {nextPrice !== undefined ? (
            <span className="text-xs font-semibold text-green-deep">
              ↓ 다음 {won(nextPrice)}
            </span>
          ) : (
            sub && <span className="text-xs text-ink-secondary">{sub}</span>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * 원본 `.wish-heart-btn`. 채워진 상태는 `wishlist` 소속 여부에서만 파생한다 —
 * 원본은 recent-viewed에서 하트 상태를 따로 하드코딩해 관심목록과 어긋나 있었다.
 */
export function HeartButton({
  title,
  active,
  onToggle,
}: {
  title: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      aria-label={`${title} ${active ? "찜 해제" : "찜하기"}`}
      className={`relative z-10 -mr-1 ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-pill ${
        active ? "text-ink" : "text-ink-secondary"
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        width={20}
        height={20}
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.9-8.6a5.5 5.5 0 0 0-.1-7.8z" />
      </svg>
    </button>
  );
}

export type Tab = { id: string; label: string; count: number };

/** 원본 `.kream-line-tab`. 카운트는 배열에서 계산해 넘긴다 — 하드코딩 금지. */
export function TabBar({
  tabs,
  active,
  onSelect,
}: {
  tabs: Tab[];
  active: string;
  onSelect: (id: string) => void;
}) {
  return (
    <SegmentControl
      label="목록 구분"
      items={tabs}
      value={active}
      onSelect={onSelect}
      className="mb-3"
    />
  );
}

/**
 * 원본 `.kream-menu-group` / `.kream-menu-item`.
 * 그룹 라벨은 카드 **안쪽 위**에 있고 줄 사이에 구분선이 없다 — 원본 CSS 그대로다.
 */
export function MenuGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-md bg-surface pt-3 pb-1 shadow-sm">
      <h2 className="px-4 text-xs font-semibold text-ink-secondary">{title}</h2>
      <div>{children}</div>
    </section>
  );
}

export function MenuItem({
  icon,
  label,
  value,
  to,
  accent,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  to: string;
  /** 원본 GETIT 레벨 줄만 우측 값을 `{color.green-deep}` 굵게 강조한다. */
  accent?: boolean;
}) {
  return (
    <Link to={to} className="flex min-h-[52px] items-center gap-3 px-4 py-3">
      <IconCircle>{icon}</IconCircle>
      <span className="shrink-0 text-sm font-semibold text-ink">{label}</span>
      <span
        className={`ml-auto truncate text-xs ${
          accent ? "font-bold text-green-deep" : "text-ink-secondary"
        }`}
      >
        {value} ›
      </span>
    </Link>
  );
}

/**
 * Content Honesty §2의 "최근 N건만" 고지. 원본에 없는 줄이라 규칙이 이기지만,
 * `{color.page}` 위에 본문을 그대로 두지 않는다 — 흰 표면 위에 올린다.
 */
export function HonestyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md bg-surface px-4 py-3 text-xs leading-relaxed text-ink-secondary shadow-sm">
      {children}
    </p>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-md bg-surface p-6 text-center text-sm text-ink-secondary shadow-sm">
      {children}
    </p>
  );
}

/**
 * 인증·백엔드가 있어야 실제로 동작하는 컨트롤 (로그아웃 · 재인증 · 프로필 사진).
 * 원본에 있던 버튼을 지우지도, 조용히 아무 일도 안 하는 버튼으로 두지도 않는다 —
 * 누르면 왜 지금은 안 되는지 말한다. 스텁 라우트와 같은 규칙이다.
 */
export function BackendPendingButton({
  label,
  note,
  className = "flex min-h-[44px] w-full items-center px-4 py-3 text-left text-sm font-semibold text-ink",
}: {
  label: string;
  note: string;
  className?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setShown(true)}
        className={className}
      >
        {label}
      </button>
      {shown && (
        <p
          role="status"
          className="px-4 pb-3 text-xs leading-relaxed text-ink-secondary"
        >
          {note}
        </p>
      )}
    </div>
  );
}
