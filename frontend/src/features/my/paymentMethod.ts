/** 마스킹된 카드번호를 뒤 4자리만 남겨 보여준다. 결제수단 화면과 체크아웃이 같이 쓴다. */
export function shortNumber(masked: string) { return masked.match(/\d{4}$/)?.[0] ? `•••• ${masked.slice(-4)}` : masked }
