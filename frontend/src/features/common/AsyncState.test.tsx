import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api'
import { FieldErrors } from './AsyncState'

const error = new ApiError(422, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
  { field: 'seatNumbers', code: 'SEAT_NUMBER_INVALID', message: '좌석 번호를 확인해주세요.' },
])

describe('FieldErrors', () => {
  it('라벨을 주면 API 필드명 대신 화면 라벨을 보여준다', () => {
    render(<FieldErrors error={error} labels={{ seatNumbers: '좌석 번호' }} />)
    expect(screen.getByText('좌석 번호')).toBeTruthy()
    expect(screen.queryByText('seatNumbers')).toBeNull()
  })
  it('라벨이 없는 필드는 서버가 준 이름을 그대로 쓴다', () => {
    render(<FieldErrors error={error} />)
    expect(screen.getByText('seatNumbers')).toBeTruthy()
  })
})
