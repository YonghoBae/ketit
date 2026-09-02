import type { ReactNode } from "react";

/**
 * 화면을 가로지르는 공용 부품. 같은 모양이 두 곳에서 다시 정의되면 반드시
 * 갈라지므로(원본 대조에서 세그먼트·토글·전송 버튼이 실제로 그랬다) 여기 한 곳에만 둔다.
 */

export type SegmentItem = { id: string; label: string; count?: number };

/**
 * 원본 `.kream-line-tab` — 흰 트랙 + `{color.line}` 테두리 + pill,
 * 활성 칸은 `{color.ink}` 채움 + 흰 글자. 밑줄 탭도, 초록 활성도 아니다.
 * 버튼 높이는 원본 36px이나 터치 타깃 44px 규칙이 이긴다.
 */
export function SegmentControl({
  label,
  items,
  value,
  onSelect,
  className = "",
}: {
  /** 그룹의 접근 가능한 이름 */
  label: string;
  items: SegmentItem[];
  value: string;
  onSelect: (id: string) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex gap-[3px] rounded-pill border border-line bg-surface p-1 ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(item.id)}
            className={`flex h-9 flex-1 shrink-0 items-center justify-center gap-1 rounded-pill text-xs transition-colors ${
              active
                ? "bg-ink font-extrabold text-surface"
                : "font-bold text-ink-secondary"
            }`}
          >
            {item.label}
            {item.count !== undefined && (
              <span className="text-[11px] font-extrabold tabular-nums">
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 원본 `.m-ico` — 리스트 행 아이콘은 32px 옅은 원형 배경 안에 든다.
 * 맨 아이콘만 놓는 건 결함이다.
 */
export function IconCircle({ children }: { children: ReactNode }) {
  return (
    <span className="m-ico flex h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-soft text-ink-secondary [&>svg]:h-4 [&>svg]:w-4">
      {children}
    </span>
  );
}

/**
 * 원본 `.money-ico` — 주문 상태 흐름의 30px 원형 아이콘.
 * 완료·진행 단계는 `{color.green-soft}` 채움 + `{color.green-line}` 테두리.
 * 10px 점(`stepDot`)과 달라야 두 타임라인이 구분된다.
 */
export function StepIcon({
  done,
  children,
}: {
  done: boolean;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-pill [&>svg]:h-[15px] [&>svg]:w-[15px] ${
        done
          ? "border border-green-line bg-green-soft text-green-deep"
          : "bg-soft text-ink-secondary"
      }`}
    >
      {children}
    </span>
  );
}

/** 원본 `#arrow-up` 심볼. 전송 버튼 전용이라 여기 둔다. */
function ArrowUpIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={19}
      height={19}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20V5" />
      <path d="m5 12 7-7 7 7" />
    </svg>
  );
}

/** 원본 `.send` — 44px ink 원 + 위쪽 화살표. 사각 텍스트 버튼이 아니다. */
export function SendButton({ label = "전송" }: { label?: string }) {
  return (
    <button
      type="submit"
      aria-label={label}
      className="grid h-11 w-11 shrink-0 place-items-center rounded-pill bg-ink text-surface shadow-[0_3px_10px_rgba(17,20,18,0.22)] active:scale-95"
    >
      <ArrowUpIcon />
    </button>
  );
}

/**
 * 원본 `.toggle` — 42×26 pill, OFF는 `{color.line}`, ON은 `{color.ink}` + 흰 노브 20px.
 * 네이티브 체크박스를 그대로 두면 스타일이 없다.
 */
export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="relative h-[26px] w-[42px] shrink-0 cursor-pointer appearance-none rounded-pill bg-line transition-colors before:absolute before:top-[3px] before:left-[3px] before:h-5 before:w-5 before:rounded-pill before:bg-surface before:shadow-[0_1px_3px_rgba(0,0,0,0.25)] before:transition-transform before:content-[''] checked:bg-ink checked:before:translate-x-4"
    />
  );
}

/**
 * 금액 입력. 상태에는 숫자만 담고 표시만 천단위로 끊는다 — `140000` 같은
 * 맨 숫자가 화면에 나오지 않게 하려는 것이다. 필드 밖 `원`은 원본 조판이다.
 */
export function MoneyInput({
  id,
  value,
  onChange,
  className = "",
  ...rest
}: {
  id?: string;
  value: string;
  onChange: (digits: string) => void;
  className?: string;
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type" | "id"
>) {
  return (
    <span className="relative flex">
      <input
        {...rest}
        id={id}
        type="text"
        inputMode="numeric"
        className={`w-full pr-9 tabular-nums ${className}`}
        value={value ? Number(value).toLocaleString("ko-KR") : ""}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-secondary"
      >
        원
      </span>
    </span>
  );
}
