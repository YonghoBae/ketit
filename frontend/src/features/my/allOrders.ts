import type { BuyerOrderItem, Page } from '../../api'

type OrderLoader = (cursor: string | undefined) => Promise<Page<BuyerOrderItem>>

/**
 * 구매 주문을 커서 끝까지 이어 받는다.
 *
 * <p>구매 관리의 `진행 중`·`지난 거래`는 서버가 아니라 화면이 가른다. 한 페이지(최대 100건,
 * `GET /api/orders`)만 받으면 101번째부터는 어느 탭에도 나오지 않는다 — 탭마다 `더 보기`를
 * 두면 다음 페이지가 다른 탭 것뿐일 때 눌러도 아무것도 늘지 않는 버튼이 된다. 그래서 끝까지
 * 받아 둔다.
 *
 * <p>같은 커서가 다시 오면 멈춘다. 서버가 커서를 잘못 잡아도 요청이 끝없이 돌지 않게 하려는
 * 것이고, 두 페이지에 걸쳐 온 주문은 한 번만 담는다.
 */
export async function loadAllOrders(load: OrderLoader): Promise<BuyerOrderItem[]> {
  const items: BuyerOrderItem[] = []
  const seenIds = new Set<number>()
  const seenCursors = new Set<string>()
  let cursor: string | undefined
  for (;;) {
    const page = await load(cursor)
    for (const item of page.items) {
      if (seenIds.has(item.id)) continue
      seenIds.add(item.id); items.push(item)
    }
    if (!page.hasNext || !page.nextCursor || seenCursors.has(page.nextCursor)) return items
    seenCursors.add(page.nextCursor)
    cursor = page.nextCursor
  }
}
