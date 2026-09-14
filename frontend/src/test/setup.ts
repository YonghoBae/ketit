import '@testing-library/jest-dom/vitest'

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
