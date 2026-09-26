import { describe, expect, it } from 'vitest'
import { seatLabel } from './seatLabel'

const reserved = { seatType: 'RESERVED' as const, seatGrade: 'R석', floor: 1, zone: 'F14', rowNo: '8', seatNumbers: [11, 12], entryNo: null }

describe('seatLabel', () => {
  it('지정석은 등급·층·구역·열·번호를 한 줄로 잇는다', () => {
    expect(seatLabel(reserved)).toBe('R석 1층 F14구역 8열 11, 12번')
  })

  it('구역에 단위를 붙이되, 이미 구역으로 끝나면 그대로 둔다', () => {
    expect(seatLabel({ ...reserved, zone: '2' })).toBe('R석 1층 2구역 8열 11, 12번')
    expect(seatLabel({ ...reserved, zone: 'A구역' })).toBe('R석 1층 A구역 8열 11, 12번')
  })

  it('비어 있는 칸은 건너뛴다', () => {
    expect(seatLabel({ ...reserved, floor: null, zone: null, seatNumbers: [] })).toBe('R석 8열')
  })

  it('스탠딩은 입장번호를 적고, 없으면 -로 둔다', () => {
    const standing = { ...reserved, seatType: 'STANDING' as const, seatGrade: '스탠딩', floor: null, zone: null, rowNo: null, seatNumbers: null }
    expect(seatLabel({ ...standing, entryNo: [120, 121] })).toBe('스탠딩 · 입장번호 120, 121')
    expect(seatLabel({ ...standing, entryNo: null })).toBe('스탠딩 · 입장번호 -')
  })
})
