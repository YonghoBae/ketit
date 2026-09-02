import { escrowSteps, type Order } from "../../data/mockData";
import {
  CheckCircleIcon,
  CheckIcon,
  MessageIcon,
  ShieldIcon,
} from "../../AppShell/icons";
import { StepIcon } from "../../ui";

/**
 * 원본 `.money-flow` — 주문 상태 흐름. 단계마다 30px 원형 아이콘을 달아
 * 양도 타임라인(10px 점)과 눈으로 구분된다. 단계 판정은 `escrowSteps`가 한다.
 */
const stepIcons = [CheckIcon, MessageIcon, ShieldIcon, CheckCircleIcon];

export default function EscrowTimeline({ order }: { order: Order }) {
  return (
    <ol className="divide-y divide-line rounded-md bg-surface px-3.5">
      {escrowSteps(order).map((step, i) => {
        const Glyph = stepIcons[i];
        return (
          <li key={step.title} className="flex items-start gap-3 py-3.5">
            <StepIcon done={step.done}>
              <Glyph />
            </StepIcon>
            <div className="flex-1">
              <p className="text-sm font-semibold text-ink">{step.title}</p>
              <p className="mt-0.5 text-xs text-ink-secondary">{step.body}</p>
            </div>
            {/* 원본 `.money-step em` — 배경 없는 우측 정렬 보조 텍스트다. */}
            <span className="shrink-0 text-xs font-semibold text-ink-secondary">
              {step.state}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
