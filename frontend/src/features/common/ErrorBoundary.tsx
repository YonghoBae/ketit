import { Component, type ErrorInfo, type ReactNode } from 'react'
import Button from './Button'

/**
 * 렌더 중에 터진 예외를 받아 내는 그물.
 *
 * <p>이게 없으면 리액트는 트리를 통째로 언마운트한다 — 화면 하나가 아니라 `#root`가 비어
 * 흰 화면이 남고, 사용자에게는 새로고침 말고 길이 없다. 서버가 안 주기로 한 필드를
 * 역참조하는 것 하나면 그렇게 된다.
 *
 * <p>클래스 컴포넌트인 이유는 리액트가 그 경계를 훅으로 제공하지 않기 때문이다. 이 리포에서
 * 클래스를 쓰는 유일한 자리이고, 다른 데로 번지게 하지 않는다.
 *
 * <p><b>경로가 바뀌면 스스로 풀린다.</b> `resetKey`에 현재 경로를 주면 된다 — 그러지 않으면
 * 한 화면에서 터진 오류가 다른 화면으로 옮겨 가도 계속 남아 앱 전체가 멈춘 것처럼 보인다.
 */
export default class ErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string },
  { error: Error | null; resetKey?: string }
> {
  state: { error: Error | null; resetKey?: string } = { error: null }

  static getDerivedStateFromProps(
    props: { children: ReactNode; resetKey?: string },
    state: { error: Error | null; resetKey?: string },
  ) {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null
  }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // 원인이 어디에도 안 남으면 재현할 수 없는 버그가 된다. 본문은 남기지 않는다.
    console.error('화면을 그리는 중 오류가 났습니다', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="rounded-md border border-orange-soft bg-surface p-5 text-sm text-ink">
        <p className="font-bold">화면을 여는 중 문제가 생겼어요.</p>
        <p className="mt-1 text-ink-secondary">
          잠시 후 다시 시도해주세요. 계속되면 다른 메뉴로 이동한 뒤 돌아와주세요.
        </p>
        <div className="mt-3 flex gap-2">
          <Button onClick={() => this.setState({ error: null })}>다시 시도</Button>
          <Button variant="secondary" onClick={() => window.location.reload()}>새로고침</Button>
        </div>
      </div>
    )
  }
}
