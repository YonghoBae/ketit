import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api'
import { FieldErrors } from './AsyncState'

const error = new ApiError(422, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
  { field: 'seatNumbers', code: 'SEAT_NUMBER_INVALID', message: '좌석 번호를 확인해주세요.' },
])

describe('FieldErrors', () => {
  it('공용 사전에 있는 필드는 라벨을 넘기지 않아도 한국어 이름으로 보인다', () => {
    render(<FieldErrors error={error} />)
    expect(screen.getByText('좌석 번호')).toBeTruthy()
    expect(screen.queryByText('seatNumbers')).toBeNull()
  })
  it('화면별 labels가 공용 사전을 덮어쓴다', () => {
    render(<FieldErrors error={error} labels={{ seatNumbers: '입장 번호' }} />)
    expect(screen.getByText('입장 번호')).toBeTruthy()
    expect(screen.queryByText('좌석 번호')).toBeNull()
  })
  it('사전에 없는 필드는 영문 이름 없이 메시지만 보여준다', () => {
    const unknown = new ApiError(409, 'VERSION_CONFLICT', '다시 시도해주세요.', [
      { field: 'listingVersion', code: 'VERSION_CONFLICT', message: '최신 정보를 다시 불러와주세요.' },
    ])
    render(<FieldErrors error={unknown} />)
    expect(screen.getByText('최신 정보를 다시 불러와주세요.')).toBeTruthy()
    expect(screen.queryByText(/listingVersion/)).toBeNull()
  })
})
