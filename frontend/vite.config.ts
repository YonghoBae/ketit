/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@route-components': fileURLToPath(new URL(
        mode === 'test' ? './src/routeComponentsForTests.ts' : './src/routeComponents.ts',
        import.meta.url,
      )),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // 기본값 5초는 이 스위트에 빡빡하다. 판매 등록 테스트는 한가한 기계에서도 2.7초가
    // 걸리고, 개발 서버·빌드가 같이 도는 동안에는 5초를 넘겨 무작위로 실패했다.
    // 조건을 잘못 기다리는 테스트는 이 값으로 가리지 말고 그 테스트를 고친다
    // (OrderChat.test.tsx의 ready()가 그 예다).
    testTimeout: 15000,
  },
}))
