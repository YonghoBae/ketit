const recoveryKey = 'ketit.chunk-recovery-url'

/**
 * 배포 직전에 열린 탭은 이전 빌드의 해시 청크 이름을 기억한다. 그 파일이 서버에서 사라지면
 * Vite가 이 이벤트를 보낸다. 최신 index.html을 한 번 다시 받아 화면을 복구하되, 서버 장애나
 * 오프라인 상태에서 무한 새로고침하지 않도록 같은 주소에서는 한 번만 시도한다.
 */
export function recoverChunkLoad(
  event: Event,
  url: string,
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  reload: () => void,
) {
  event.preventDefault()
  if (storage.getItem(recoveryKey) === url) return false
  storage.setItem(recoveryKey, url)
  reload()
  return true
}

export function installChunkRecovery() {
  window.addEventListener('vite:preloadError', (event) => {
    recoverChunkLoad(event, window.location.href, window.sessionStorage, () => window.location.reload())
  })
}

/** 새 앱이 정상적으로 그려졌다면 다음 배포 때 다시 한 번 복구할 수 있게 표식을 비운다. */
export function clearChunkRecoveryMarker(storage: Pick<Storage, 'removeItem'> = window.sessionStorage) {
  storage.removeItem(recoveryKey)
}

