// The costume competition (docs/costume-competition.md).

export type JuryStatus = 'undecided' | 'yes' | 'maybe' | 'no'

export interface CostumeCategory {
  id: string
  event_id: string
  name: string
  slots: number
  sort_order: number
}

export interface Contestant {
  id: string
  event_id: string
  number: number
  name: string
  comment: string | null
  photo_public_id: string | null
  jury_status: JuryStatus
  jury_category_id: string | null
  // Honorable mention candidates: 1 = first choice, 2 = first reserve, ...
  mention_rank: number | null
}

// Every event starts with these. One name for both languages, since they are read out on stage.
export const DEFAULT_CATEGORIES = [
  'Kvällens tema / Theme of the night',
  'Hantverk / Craftiness',
  'Originalitet / Originality',
]

export const nextFreeNumber = (contestants: Pick<Contestant, 'number'>[]): number => {
  const taken = new Set(contestants.map((c) => c.number))
  let number = 1
  while (taken.has(number)) number++
  return number
}

export const categoryWinners = (contestants: Contestant[], categoryId: string): Contestant[] =>
  contestants.filter((c) => c.jury_status === 'yes' && c.jury_category_id === categoryId)

export const mentionCandidates = (contestants: Contestant[]): Contestant[] =>
  contestants
    .filter((c) => c.mention_rank !== null)
    .sort((a, b) => a.mention_rank! - b.mention_rank! || a.number - b.number)

// What the jury's choice changes on a contestant. `choice` is a category id, 'mention' or ''.
export const assignChoice = (
  contestants: Contestant[],
  contestant: Contestant,
  choice: string
): Pick<Contestant, 'jury_category_id' | 'mention_rank'> => {
  if (choice !== 'mention') return { jury_category_id: choice || null, mention_rank: null }
  const last = Math.max(0, ...contestants.map((c) => c.mention_rank ?? 0))
  return { jury_category_id: null, mention_rank: contestant.mention_rank ?? last + 1 }
}
