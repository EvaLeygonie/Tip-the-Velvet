import { describe, expect, it } from 'vitest'
import {
  assignChoice,
  categoryWinners,
  mentionCandidates,
  nextFreeNumber,
  type Contestant,
} from '@/lib/costume'

const contestant = (number: number, patch: Partial<Contestant> = {}): Contestant => ({
  id: String(number),
  event_id: 'e',
  number,
  name: `N${number}`,
  comment: null,
  photo_public_id: null,
  jury_status: 'undecided',
  jury_category_id: null,
  mention_rank: null,
  ...patch,
})

describe('costume competition', () => {
  it('suggests the first unused number', () => {
    expect(nextFreeNumber([])).toBe(1)
    expect(nextFreeNumber([contestant(1), contestant(3)])).toBe(2)
  })

  it('counts only a yes as a category winner', () => {
    const list = [
      contestant(1, { jury_status: 'yes', jury_category_id: 'a' }),
      contestant(2, { jury_status: 'maybe', jury_category_id: 'a' }),
    ]
    expect(categoryWinners(list, 'a').map((c) => c.number)).toEqual([1])
  })

  it('adds honorable mention candidates after the earlier ones', () => {
    const list = [contestant(1, { mention_rank: 2 }), contestant(2)]
    expect(assignChoice(list, list[1], 'mention')).toEqual({
      jury_category_id: null,
      mention_rank: 3,
    })
    expect(assignChoice(list, list[0], 'mention').mention_rank).toBe(2)
    expect(assignChoice(list, list[0], 'a')).toEqual({
      jury_category_id: 'a',
      mention_rank: null,
    })
  })

  it('orders the candidates by rank', () => {
    const list = [contestant(1, { mention_rank: 2 }), contestant(2, { mention_rank: 1 })]
    expect(mentionCandidates(list).map((c) => c.number)).toEqual([2, 1])
  })
})
