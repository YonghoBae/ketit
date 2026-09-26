import { beforeEach } from 'vitest'
import { clearListingSearchCache } from '../api/useListingSearch'
import { resetHistoryTrail } from '../AppShell/historyTrail'
import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// jsdom에는 scrollIntoView가 없다. 실제 브라우저에는 있고, 판매 등록 폼이 첫 오류로
// 화면을 옮길 때 쓴다(ListingEditor.focusFirstError). 스크롤 동작 자체는 브라우저에서
// 확인하고, 여기서는 호출이 터지지 않게만 채운다.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}

// jsdom에는 <dialog>의 showModal/close가 없다. Modal은 그 위에서 동작하므로 열림 여부를
// open 속성으로만 흉내 낸다. 포커스 가둠과 배경 비활성화는 브라우저에서 확인한다.
for (const method of ['showModal', 'close'] as const) {
  if (!HTMLDialogElement.prototype[method]) {
    Object.defineProperty(HTMLDialogElement.prototype, method, {
      configurable: true,
      value(this: HTMLDialogElement) { if (method === 'showModal') this.setAttribute('open', ''); else this.removeAttribute('open') },
    })
  }
}

// jsdom의 Blob에는 stream()이 없다. undici(Node의 fetch 구현)가 `new Response(blob)`에서
// 그것을 부르므로, jsdom 환경에서 Blob이나 File을 응답 본문으로 쓰면 `object.stream is not
// a function`으로 터진다 — 코드가 아니라 테스트 환경의 구멍이다. File이 Blob을 상속하므로
// 여기 하나로 둘 다 덮인다. arrayBuffer()는 jsdom에 있으니 그것으로 한 덩어리를 흘린다.
if (!Blob.prototype.stream) {
  Blob.prototype.stream = function (this: Blob) {
    return new ReadableStream({
      start: async (controller) => {
        controller.enqueue(new Uint8Array(await this.arrayBuffer()))
        controller.close()
      },
    })
  }
}

// testing-library의 findBy·waitFor 기본 제한시간은 1초다. 화면 전환을 기다리는
// 단정문이 개발 서버·빌드와 함께 돌 때 그 1초를 넘겨 무작위로 실패했다. 조건 자체는
// 옳으므로 여유만 늘린다 — 조건이 틀린 경우는 이 값이 아니라 그 테스트를 고친다.
configure({ asyncUtilTimeout: 5000 })

// jsdom에는 관측자 API가 없다. Embla Carousel이 폭 변화(ResizeObserver)와 보이는 슬라이드
// 판정(IntersectionObserver)에 쓰는데, 없으면 예외가 나고 **캐러셀이 있는 화면 전체가 빈 채로
// 렌더된다** — 에러 경계가 없어 조용히 사라지므로 단언이 "요소를 찾지 못했다"로만 실패한다.
// 여기서는 관측만 흉내 내고 실제 넘기기·화살표 동작은 브라우저에서 확인한다.
class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}
for (const name of ['ResizeObserver', 'IntersectionObserver'] as const) {
  if (!(name in globalThis)) {
    Object.defineProperty(globalThis, name, { configurable: true, value: ObserverStub })
  }
}

// jsdom에는 matchMedia가 없다. Embla Carousel이 브레이크포인트별 옵션을 이것으로 가른다.
// 항상 "맞지 않음"으로 답해 기본 옵션만 쓰이게 한다 — 반응형 동작은 브라우저에서 확인한다.
if (!globalThis.matchMedia) {
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      media: query,
      matches: false,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }),
  })
}


// Node 22부터 `globalThis.localStorage`가 런타임 자체에 생겼다. vitest의 jsdom 환경은
// 이미 전역에 있는 이름을 덮지 않으므로 jsdom의 진짜 저장소가 올라오지 못하고, Node가
// 심어 둔 쪽은 `--localstorage-file` 없이는 메서드가 없는 껍데기라 `localStorage.getItem
// is not a function`으로 터진다 — Node 25에서 테스트 42개가 이것 하나로 깨졌다.
// 코드가 아니라 실행 환경의 구멍이므로 위의 jsdom 보완들과 같은 자리에서 메운다.
// jsdom 쪽이 정상으로 올라온 환경에서는 조건이 거짓이라 아무것도 하지 않는다.
if (typeof globalThis.localStorage?.getItem !== 'function') {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      setItem: (key: string, value: string) => { store.set(String(key), String(value)) },
      removeItem: (key: string) => { store.delete(String(key)) },
      clear: () => { store.clear() },
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() { return store.size },
    },
  })
}

// 조회 훅의 메모리 캐시는 모듈 수준이라 같은 파일의 테스트끼리 응답을 물려받는다.
// 테스트마다 다른 목을 세우므로 매번 비운다. 백바가 읽는 히스토리 기록(`historyTrail`)도
// 모듈 수준이고, 메모리 라우터의 첫 항목 key가 늘 `default`라 비우지 않으면 앞 테스트의
// 항목과 섞인다.
beforeEach(() => { clearListingSearchCache(); resetHistoryTrail() })
