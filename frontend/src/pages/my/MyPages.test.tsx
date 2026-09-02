import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import App from "../../App";
import { StoreProvider } from "../../data/store";
import {
  initialAgents,
  initialOrders,
  orderStatusLabel,
  paymentMethods,
  recentlyViewed,
  reviewCount,
  sellerListings,
  settlementAccount,
  wishlist,
  won,
} from "../../data/mockData";

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  );
}

describe("MY 홈", () => {
  it("shows the profile, real summary counts and the entry points to the ten sub screens", () => {
    renderAt("/my");
    expect(screen.getByText("제이엠")).toBeInTheDocument();
    expect(screen.getByText("신뢰점수 ★ 4.8")).toBeInTheDocument();
    expect(screen.getByText("정상")).toBeInTheDocument();

    // 구매 = 주문 + 예약구매 전부(구매 내역 `전체` 탭과 같은 수), 판매 3 = sellerListings
    // 두 요약 블록의 합계가 우연히 같은 수라 getAllByText로 각각 존재를 확인한다.
    for (const total of [
      initialOrders.length + initialAgents.length,
      sellerListings.length,
    ]) {
      expect(screen.getAllByText(`전체 ${total}건 ›`).length).toBeGreaterThan(0);
    }

    for (const to of [
      "/my/profile",
      "/my/wishlist",
      "/my/recent",
      "/my/reviews",
      "/my/purchases",
      "/my/sales",
      "/my/addresses",
      "/my/payments",
      "/my/notifications",
      "/my/support",
    ]) {
      expect(document.querySelector(`a[href="${to}"]`)).not.toBeNull();
    }
  });

  it("uses the real 후기 count (12), not the 14 the original screen hardcoded", () => {
    renderAt("/my");
    expect(screen.getByText(`${reviewCount}개 보기 ›`)).toBeInTheDocument();
    expect(screen.queryByText(/14개/)).not.toBeInTheDocument();
  });

  it("shows 정산 완료 0 because no listing is SOLD", () => {
    renderAt("/my");
    const cell = screen.getByText("정산 완료").parentElement as HTMLElement;
    expect(within(cell).getByText("0")).toBeInTheDocument();
  });

  // 구성 회귀 방지 — 원본은 섹션 제목이 카드 **밖 위**, 아이콘은 원형 배경 **안**이다.
  it("keeps the summary heading outside the stat card and every menu icon inside a circle", () => {
    renderAt("/my");
    const card = screen.getByTestId("summary-card-/my/purchases");
    const heading = screen.getByText("구매 내역");
    expect(card.contains(heading)).toBe(false);
    expect(heading.parentElement?.nextElementSibling).toBe(card);

    const row = screen.getByRole("link", { name: /관심 티켓 목록/ });
    const circle = row.querySelector(".m-ico");
    expect(circle).not.toBeNull();
    expect(circle?.querySelector("svg")).not.toBeNull();
  });
});

describe("관심 티켓 · 최근 본 티켓", () => {
  it("lists every wishlist row with the price its source provides", () => {
    renderAt("/my/wishlist");
    expect(
      screen.getByRole("heading", { level: 1, name: "관심 티켓" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(wishlist.length);
    // 역경매 줄은 역경매 현재가, 일반 줄은 티켓가
    expect(screen.getByText("178,000원")).toBeInTheDocument();
    expect(screen.getByText("↓ 다음 174,000원")).toBeInTheDocument();
    expect(screen.getByText("121,000원")).toBeInTheDocument();
  });

  it("removes a row when its heart is toggled off", async () => {
    const user = userEvent.setup();
    renderAt("/my/wishlist");
    await user.click(
      screen.getByRole("button", { name: "DAY6 2026 WORLD TOUR 찜 해제" }),
    );
    expect(screen.getAllByRole("article")).toHaveLength(wishlist.length - 1);
    expect(screen.queryByText("DAY6 2026 WORLD TOUR")).not.toBeInTheDocument();
  });

  it("removes and re-adds a ticket from 최근 본 티켓 (하트는 관심목록 소속에서 파생)", async () => {
    const user = userEvent.setup();
    renderAt("/my/recent");
    // 픽스처가 찜/미찜을 섞어 두므로 두 상태가 같은 목록에 함께 보인다.
    const heart = (title: string) =>
      screen.getByRole("button", { name: new RegExp(`^${title} 찜`) });
    expect(heart("DAY6 2026 WORLD TOUR")).toHaveAttribute("aria-pressed", "true");
    expect(heart("IU THE GOLDEN HOUR")).toHaveAttribute("aria-pressed", "false");
    await user.click(heart("IU THE GOLDEN HOUR"));
    expect(heart("IU THE GOLDEN HOUR")).toHaveAttribute("aria-pressed", "true");
    await user.click(heart("IU THE GOLDEN HOUR"));
    expect(heart("IU THE GOLDEN HOUR")).toHaveAttribute("aria-pressed", "false");
  });

  it("empties 최근 본 티켓 when 전체 삭제 is pressed", async () => {
    const user = userEvent.setup();
    renderAt("/my/recent");
    expect(screen.getAllByRole("article")).toHaveLength(recentlyViewed.length);
    await user.click(screen.getByRole("button", { name: "전체 삭제" }));
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(screen.getByText("최근 본 티켓이 없어요.")).toBeInTheDocument();
  });
});

describe("구매·판매 내역", () => {
  it("lists orders plus the 감시 중 예약구매, and filters to those on 예약구매 중", async () => {
    const user = userEvent.setup();
    renderAt("/my/purchases");
    const active = initialAgents.filter((a) => a.status === "ACTIVE");
    // 멈춘 예약구매는 어느 탭에도 속하지 않는다 — `전체`는 나머지 탭의 합이다.
    expect(screen.getAllByRole("article")).toHaveLength(
      initialOrders.length + active.length,
    );
    // 주문 줄과 예약구매 줄은 서로 다른 공연이다 (같은 포스터가 두 번 나오지 않는다).
    const posters = screen
      .getAllByRole("article")
      .map((el) => el.querySelector("img")?.getAttribute("src"));
    expect(new Set(posters).size).toBe(posters.length);
    await user.click(screen.getByRole("button", { name: /예약구매 중/ }));
    expect(screen.getAllByRole("article")).toHaveLength(active.length);
    await user.click(screen.getByRole("button", { name: /전체/ }));
    // 예약구매 줄은 결제 금액이 아니라 상한가다 — 화면이 그렇게 말해야 한다.
    expect(
      screen.getByText(
        /예약구매 줄의 금액은 결제 금액이 아니라 희망 상한가예요/,
      ),
    ).toBeInTheDocument();
  });

  it("shows each order total as amount + deliveryFee", () => {
    renderAt("/my/purchases");
    for (const order of initialOrders) {
      expect(
        screen.getByText(won(order.amount + order.deliveryFee)),
      ).toBeInTheDocument();
    }
  });

  it("renders the mapped status label, never the raw enum", () => {
    renderAt("/my/purchases");
    for (const order of initialOrders) {
      expect(
        screen.getByText(orderStatusLabel[order.status]),
      ).toBeInTheDocument();
      expect(screen.queryByText(order.status)).not.toBeInTheDocument();
    }
    expect(screen.queryByText("ACTIVE")).not.toBeInTheDocument();
  });

  it("keeps every purchase tab count equal to the rows it renders", async () => {
    const user = userEvent.setup();
    renderAt("/my/purchases");
    for (const label of ["전체", "예약구매 중", "진행 중", "종료"]) {
      const tab = screen.getByRole("button", { name: new RegExp(label) });
      const count = Number(within(tab).getByText(/^\d+$/).textContent);
      await user.click(tab);
      expect(screen.queryAllByRole("article")).toHaveLength(count);
    }
  });

  it("filters the purchase list by tab", async () => {
    const user = userEvent.setup();
    renderAt("/my/purchases");
    await user.click(screen.getByRole("button", { name: /종료/ }));
    expect(
      screen.getByText("이 조건의 구매 내역이 없어요."),
    ).toBeInTheDocument();
  });

  it("derives 판매 내역 from sellerListings and shows 완료 0", () => {
    renderAt("/my/sales");
    expect(screen.getAllByRole("article")).toHaveLength(sellerListings.length);
    const sold = screen.getByRole("button", { name: /완료/ });
    expect(within(sold).getByText("0")).toBeInTheDocument();
  });

  it("keeps every sales tab count equal to the rows it renders", async () => {
    const user = userEvent.setup();
    renderAt("/my/sales");
    for (const label of ["전체", "역경매", "일반판매", "완료"]) {
      const tab = screen.getByRole("button", { name: new RegExp(label) });
      const count = Number(within(tab).getByText(/^\d+$/).textContent);
      await user.click(tab);
      expect(screen.queryAllByRole("article")).toHaveLength(count);
    }
  });

  it("draws a normal listing the way the original did: 일반 판매 · 판매 중 · 회차", () => {
    renderAt("/my/sales");
    expect(screen.getByText("149,000원")).toBeInTheDocument();
    expect(screen.getByText("일반 판매")).toBeInTheDocument();
    expect(screen.getByText("판매 중")).toBeInTheDocument();
    expect(screen.getByText("9/13(토) 18:00 · D-20")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "+ 등록" })).toHaveAttribute(
      "href",
      "/sell",
    );
  });
});

describe("내 정보 & 설정", () => {
  it("shows the profile form with a masked verification number", () => {
    renderAt("/my/profile");
    expect(screen.getByLabelText("닉네임")).toHaveValue("제이엠");
    expect(screen.getByLabelText("이메일 계정")).toHaveAttribute("readonly");
    expect(screen.getByText(/010-••••-4821/)).toBeInTheDocument();
  });

  it("lists both addresses with the default badge", () => {
    renderAt("/my/addresses");
    expect(screen.getByText("우리집 (기본 배송지)")).toBeInTheDocument();
    expect(screen.getByText("회사 (실물 티켓 수령)")).toBeInTheDocument();
    expect(screen.getByText("기본")).toBeInTheDocument();
  });

  it("never exposes more than a masked card tail", () => {
    renderAt("/my/payments");
    for (const method of paymentMethods) {
      expect(screen.getByText(method.maskedNumber)).toBeInTheDocument();
    }
    expect(
      screen.getByText(settlementAccount.maskedNumber, { exact: false }),
    ).toBeInTheDocument();
    // 7자리 이상 연속 숫자(카드 원문)나 CVC 라벨이 화면 어디에도 없어야 한다.
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/\d{7,}/);
    expect(text).not.toMatch(/CVC|CVV/i);
  });

  it("toggles a notification setting locally", async () => {
    const user = userEvent.setup();
    renderAt("/my/notifications");
    const toggle = screen.getByRole("checkbox", {
      name: /예약구매 매칭 \/ 결제 알림/,
    });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(toggle).not.toBeChecked();
  });

  it("shows the support CTA and opens an FAQ answer", async () => {
    const user = userEvent.setup();
    renderAt("/my/support");
    expect(
      screen.getByRole("link", { name: "1:1 고객센터 상담 시작" }),
    ).toBeInTheDocument();
    await user.click(screen.getByText(/역경매 최저가 도달 후 유지/));
    expect(screen.getByText(/최저가에 도달하면/)).toBeVisible();
  });

  it("shows the trust level and both reviews", () => {
    renderAt("/my/reviews");
    expect(screen.getByText("GETIT Lv.42")).toBeInTheDocument();
    expect(
      screen.getByText(`받은 거래 후기 (${reviewCount}건)`),
    ).toBeInTheDocument();
    expect(screen.getByText("민수 님")).toBeInTheDocument();
    expect(screen.getByText("카메라조아 님")).toBeInTheDocument();
  });
});

// 결함 5·6·10 — `/my` 묶음의 조작 컨트롤. 상태로 뒷받침되는 것과, 백엔드가
// 있어야 하는 것을 나눠서 확인한다.
describe("/my 조작 컨트롤", () => {
  it("adds and edits an address", async () => {
    const user = userEvent.setup();
    renderAt("/my/addresses");
    expect(screen.getAllByRole("button", { name: "수정" })).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "+ 추가" }));
    await user.type(screen.getByLabelText("배송지 이름"), "본가");
    await user.type(
      screen.getByLabelText("주소"),
      "부산광역시 해운대구 센텀로 1",
    );
    await user.type(
      screen.getByLabelText("받는 분 · 연락처"),
      "제이엠 · 010-0000-0000",
    );
    await user.click(screen.getByRole("button", { name: "저장" }));
    expect(screen.getByText("본가")).toBeInTheDocument();
    expect(
      screen.getByText("부산광역시 해운대구 센텀로 1"),
    ).toBeInTheDocument();

    // 수정: 마지막 줄(방금 추가한 배송지)을 기본 배송지로 올린다.
    const rows = screen.getAllByRole("button", { name: "수정" });
    await user.click(rows[rows.length - 1]);
    await user.click(screen.getByLabelText("기본 배송지로 설정"));
    await user.click(screen.getByRole("button", { name: "저장" }));
    // 기본 배송지는 언제나 정확히 하나다.
    expect(screen.getAllByText("기본")).toHaveLength(1);

    // 원본 주소 카드에는 `수정` 하나뿐이다 — 삭제 컨트롤을 새로 만들지 않는다.
    expect(screen.queryByRole("button", { name: "삭제" })).not.toBeInTheDocument();
  });

  it("adds a masked card — never a PAN or CVC", async () => {
    const user = userEvent.setup();
    renderAt("/my/payments");
    expect(
      screen.getByText(`등록된 결제 카드 (${paymentMethods.length})`),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "+ 카드 추가" }));
    expect(
      screen.queryByLabelText(/CVC|보안코드|카드 번호$/),
    ).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("카드사"), "국민카드");
    await user.type(screen.getByLabelText("카드 번호 뒤 4자리"), "1234");
    await user.type(screen.getByLabelText("카드 명의자"), "kim ssafy");
    await user.type(screen.getByLabelText("유효기간 (MM/YY)"), "01/30");
    await user.click(screen.getByRole("button", { name: "카드 등록" }));

    expect(
      screen.getByText(`등록된 결제 카드 (${paymentMethods.length + 1})`),
    ).toBeInTheDocument();
    expect(screen.getByText("•••• •••• •••• 1234")).toBeInTheDocument();

    // 원본 카드 플레이트에는 삭제 컨트롤이 없다 — 카드 안에 카드를 넣지 않는다.
    expect(screen.queryByRole("button", { name: /삭제/ })).not.toBeInTheDocument();
  });

  it("clears the recently-viewed list", async () => {
    const user = userEvent.setup();
    renderAt("/my/recent");
    await user.click(screen.getByRole("button", { name: "전체 삭제" }));
    expect(screen.getByText("최근 본 티켓이 없어요.")).toBeInTheDocument();
  });

  it("removes a wishlist row through 편집", async () => {
    const user = userEvent.setup();
    renderAt("/my/wishlist");
    await user.click(screen.getByRole("button", { name: "편집" }));
    const remove = screen.getAllByRole("button", { name: /^삭제/ });
    expect(remove).toHaveLength(wishlist.length);
    await user.click(remove[0]);
    expect(screen.getAllByRole("button", { name: /^삭제/ })).toHaveLength(
      wishlist.length - 1,
    );
  });

  it("says plainly why 로그아웃 · 계정 관리 cannot run yet", async () => {
    const user = userEvent.setup();
    renderAt("/my");
    await user.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(screen.getByRole("status")).toHaveTextContent(/로그인 세션/);
    expect(
      screen.getByRole("button", { name: "계정 관리 ›" }),
    ).toBeInTheDocument();
  });

  it("says plainly why 프로필 사진 변경 · 재인증 cannot run yet", async () => {
    const user = userEvent.setup();
    renderAt("/my/profile");
    await user.click(screen.getByRole("button", { name: "프로필 사진 변경" }));
    expect(screen.getByRole("status")).toHaveTextContent(/이미지 저장소/);
    await user.click(screen.getByRole("button", { name: "재인증 ›" }));
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });
});
