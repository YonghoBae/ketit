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

// testing-library의 findBy·waitFor 기본 제한시간은 1초다. 화면 전환을 기다리는
// 단정문이 개발 서버·빌드와 함께 돌 때 그 1초를 넘겨 무작위로 실패했다. 조건 자체는
// 옳으므로 여유만 늘린다 — 조건이 틀린 경우는 이 값이 아니라 그 테스트를 고친다.
configure({ asyncUtilTimeout: 5000 })
