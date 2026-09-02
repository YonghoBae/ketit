import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import {
  agentStatusLabel,
  escrowSteps,
  orderStatusLabel,
  initialOrders,
  payModeLabel,
  priceOfferStatusLabel,
  reservationStatusLabel,
  sellerStatusLabel,
} from "./data/mockData";
import { MemoryRouter } from "react-router";
import BackBar from "./AppShell/BackBar";
import EscrowTimeline from "./features/trade/EscrowTimeline";
import TransferTimeline from "./features/trade/TransferTimeline";
import {
  IconCircle,
  MoneyInput,
  SegmentControl,
  SendButton,
  Toggle,
} from "./ui";

/** 고정 상태 어휘. 화면 문구에 이 토큰이 섞이면 결함이다. */
const ENUMS =
  /\b(PAID|TICKET_SENT|CONFIRMED|DISPUTED|REFUND_PENDING|CANCELLED|REFUNDED|AVAILABLE|RESERVED|PAYMENT_PENDING|SUSPENDED_BY_POLICY|SOLD|ACTIVE|PAUSED|EXPIRED|DONE|PENDING|ACCEPTED|REJECTED|WITHDRAWN|AUTO_PAY|NOTIFY_ONLY|TEMPORARILY_SUSPENDED|PERMANENTLY_SUSPENDED)\b/;

describe("SegmentControl", () => {
  it("marks exactly one cell active and reports the picked id", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState("all");
      return (
        <SegmentControl
          label="목록 구분"
          items={[
            { id: "all", label: "전체", count: 3 },
            { id: "open", label: "진행 중", count: 1 },
          ]}
          value={value}
          onSelect={setValue}
        />
      );
    }
    render(<Harness />);

    const pressed = () =>
      screen
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-pressed") === "true");
    expect(pressed()).toHaveLength(1);
    expect(pressed()[0]).toHaveTextContent("전체");

    await user.click(screen.getByRole("button", { name: /진행 중/ }));
    expect(pressed()).toHaveLength(1);
    expect(pressed()[0]).toHaveTextContent("진행 중");
  });
});

describe("Toggle", () => {
  it("exposes a checked state and flips from the keyboard", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [on, setOn] = useState(false);
      return <Toggle label="매칭 알림" checked={on} onChange={setOn} />;
    }
    render(<Harness />);

    const toggle = screen.getByRole("checkbox", { name: "매칭 알림" });
    expect(toggle).not.toBeChecked();
    toggle.focus();
    await user.keyboard(" ");
    expect(toggle).toBeChecked();
  });
});

describe("SendButton", () => {
  it("keeps an accessible name once the label is only an icon", () => {
    render(<SendButton />);
    expect(screen.getByRole("button", { name: "전송" })).toBeInTheDocument();
  });
});

describe("MoneyInput", () => {
  it("shows the amount grouped while keeping the raw digits typable", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState("140000");
      return (
        <MoneyInput
          aria-label="목표 구매가"
          value={value}
          onChange={setValue}
        />
      );
    }
    render(<Harness />);

    const input = screen.getByLabelText("목표 구매가");
    expect(input).toHaveValue("140,000");
    await user.clear(input);
    await user.type(input, "99000");
    expect(input).toHaveValue("99,000");
  });
});

describe("상태 어휘 매핑", () => {
  it("never lets a raw enum reach a rendered label", () => {
    const labels = [
      ...Object.values(orderStatusLabel),
      ...Object.values(priceOfferStatusLabel),
      ...Object.values(reservationStatusLabel),
      ...Object.values(sellerStatusLabel),
      ...Object.values(agentStatusLabel),
      ...Object.values(payModeLabel),
    ];
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(label).not.toMatch(ENUMS);
  });

  it("keeps the escrow timeline free of enums too", () => {
    const order = { status: "PAID" } as Parameters<typeof escrowSteps>[0];
    for (const step of escrowSteps(order)) {
      expect(step.title).not.toMatch(ENUMS);
      expect(step.state).not.toMatch(ENUMS);
    }
  });
});

describe("타이틀 바 / 백 바", () => {
  it("drops the back affordance on a tab destination", () => {
    const { rerender } = render(
      <MemoryRouter>
        <BackBar title="MY" back={false} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("button", { name: "뒤로" })).toBeNull();

    rerender(
      <MemoryRouter>
        <BackBar title="관심 티켓" />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "뒤로" })).toBeInTheDocument();
  });
});

describe("타임라인 표기", () => {
  it("gives the escrow flow circular icons the transfer flow does not have", () => {
    const order = initialOrders[0];
    const { container: escrow } = render(<EscrowTimeline order={order} />);
    const { container: transfer } = render(<TransferTimeline order={order} />);
    expect(escrow.querySelectorAll("li svg")).toHaveLength(
      escrowSteps(order).length,
    );
    expect(transfer.querySelectorAll("li svg")).toHaveLength(0);
  });
});

describe("IconCircle", () => {
  it("wraps a list-row glyph in the pale circle rather than leaving it bare", () => {
    const { container } = render(
      <IconCircle>
        <svg />
      </IconCircle>,
    );
    expect(container.querySelector(".m-ico > svg")).not.toBeNull();
  });
});
