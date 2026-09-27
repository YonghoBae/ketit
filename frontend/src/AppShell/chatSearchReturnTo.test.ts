import { describe, expect, it } from "vitest";
import {
  CHAT_SEARCH_RETURN_TO,
  chatSearchReturnTo,
} from "./chatSearchReturnTo";

describe("chatSearchReturnTo", () => {
  it("챗봇이 넘긴 허용된 복귀 경로만 사용한다", () => {
    expect(chatSearchReturnTo({ returnTo: CHAT_SEARCH_RETURN_TO })).toBe(
      CHAT_SEARCH_RETURN_TO,
    );
  });

  it("직접 진입과 임의 경로는 기존 뒤로가기 흐름을 유지한다", () => {
    expect(chatSearchReturnTo(null)).toBeNull();
    expect(chatSearchReturnTo({ returnTo: "/" })).toBeNull();
    expect(chatSearchReturnTo({ returnTo: "https://example.com" })).toBeNull();
    expect(
      chatSearchReturnTo({ returnTo: "/search/chat?redirect=/admin" }),
    ).toBeNull();
  });
});
