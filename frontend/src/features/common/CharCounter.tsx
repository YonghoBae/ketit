/**
 * 긴 입력칸의 글자 수 표시. `maxLength`만 걸면 사용자는 왜 더 안 쳐지는지 모른 채 막힌다.
 *
 * **`maxLength`와 같은 UTF-16 코드유닛으로 센다.** 자바 `String.length()`·`@Size`도 같은
 * 기준이라 화면과 서버가 같은 값에서 막힌다. `[...value].length`(코드포인트)로 바꾸면
 * 이모지가 섞인 값에서 화면은 통과시키고 서버가 거부한다.
 *
 * 수백 자를 치는 칸(매물 설명·후기·분쟁 설명)에만 쓴다. 닉네임 30자처럼 실수로 넘지 않는
 * 길이에는 붙이지 않는다 — 화면에 글을 늘릴 뿐이다.
 */
export default function CharCounter({ value, max, id }: { value: string; max: number; id?: string }) {
  return <p id={id} aria-live="polite" className="text-right text-xs text-ink-secondary tabular-nums">{value.length} / {max}</p>
}
