import '@testing-library/jest-dom/vitest'

// jsdom에는 scrollIntoView가 없다. 실제 브라우저에는 있고, 판매 등록 폼이 첫 오류로
// 화면을 옮길 때 쓴다(ListingEditor.focusFirstError). 스크롤 동작 자체는 브라우저에서
// 확인하고, 여기서는 호출이 터지지 않게만 채운다.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}
