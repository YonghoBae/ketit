import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import App from './App.tsx'
import { AuthProvider } from './auth/AuthProvider'
import { StoreProvider } from './data/store'
import { clearChunkRecoveryMarker, installChunkRecovery } from './features/common/chunkRecovery'
// Pretendard를 실제로 받아 온다. 이게 없으면 `--font-sans`의 첫 줄은 이름뿐이고, 폰트가
// 깔려 있지 않은 기기(안드로이드 대부분·윈도우 기본)는 조용히 시스템 폰트로 떨어진다.
// dynamic subset이라 92조각 중 화면에 실제로 쓰인 글자의 조각만 받고, 패키지 CSS가
// `font-display: swap`을 이미 달고 있어 폰트가 늦어도 글자는 먼저 보인다.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './index.css'

const router = createBrowserRouter([{ path: '*', element: <App /> }])

installChunkRecovery()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <StoreProvider>
        <RouterProvider router={router} />
      </StoreProvider>
    </AuthProvider>
  </StrictMode>,
)

// 초기 앱이 정상적으로 실행된 뒤에만 이전 청크 복구 표식을 비운다.
window.setTimeout(() => clearChunkRecoveryMarker(), 0)
