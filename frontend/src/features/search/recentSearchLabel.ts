/** 실제 검색어는 보존하고 최근 검색어 칩에 보이는 문자열만 10글자로 줄인다. */
export function recentSearchLabel(query: string): string {
  const characters = Array.from(query)
  return characters.length > 10 ? `${characters.slice(0, 10).join('')}...` : query
}
