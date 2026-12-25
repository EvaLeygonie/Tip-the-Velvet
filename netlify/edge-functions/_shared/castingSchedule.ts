// When each casting call email goes out. Used by the daily job that sends them, and by the admin
// pages that show what is planned or has gone wrong. Dates are plain 'YYYY-MM-DD' strings.
import { CASTING_NEWS_KINDS, type CastingNewsKind } from './castingNewsHtml.ts'

export interface CastingDates {
  status: string | null
  revealDate: string | null
  start: string | null
  deadline: string | null
}

export interface CastingSendState {
  sent_at: string | null
  send_error?: string | null
}

export const addDays = (isoDate: string, days: number): string => {
  const date = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const todayInSweden = (): string =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' })

// The first and last day an email may still go out by itself. A missed or failed send is retried
// inside this window; after it the email is out of date and is left alone.
export const sendWindow = (
  kind: CastingNewsKind,
  { start, deadline }: Pick<CastingDates, 'start' | 'deadline'>
): { from: string; to: string } | null => {
  if (!start || !deadline) return null
  const first = start.slice(0, 10)
  const last = deadline.slice(0, 10)
  if (kind === 'open') return { from: first, to: last }
  if (kind === 'closed') return { from: addDays(last, 1), to: addDays(last, 4) }
  // A casting shorter than a week gets its reminder after the opening email, not with it
  const weekBefore = addDays(last, -7)
  const from = weekBefore > first ? weekBefore : addDays(first, 1)
  const to = addDays(last, -1)
  return from <= to ? { from, to } : null
}

// Nothing goes out for an event that guests can't see yet
export const isAnnounced = (event: CastingDates, today: string): boolean =>
  event.status === 'published' && (!event.revealDate || event.revealDate.slice(0, 10) <= today)

export const dueKinds = (
  event: CastingDates,
  states: Partial<Record<CastingNewsKind, CastingSendState>>,
  today: string
): CastingNewsKind[] => {
  if (!isAnnounced(event, today)) return []
  return CASTING_NEWS_KINDS.filter((kind) => {
    const window = sendWindow(kind, event)
    const state = states[kind]
    const unfinished = !state?.sent_at || !!state.send_error
    return !!window && unfinished && window.from <= today && today <= window.to
  })
}

export interface CastingProblem {
  kind: CastingNewsKind
  // null when the day has passed without the email going out
  error: string | null
}

// What the board needs to know about: a failed send, or an email whose day has passed unsent
export const problemKinds = (
  event: CastingDates,
  states: Partial<Record<CastingNewsKind, CastingSendState>>,
  today: string
): CastingProblem[] =>
  CASTING_NEWS_KINDS.flatMap((kind): CastingProblem[] => {
    const window = sendWindow(kind, event)
    const state = states[kind]
    if (state?.send_error) return [{ kind, error: state.send_error }]
    const overdue =
      !!window && !state?.sent_at && window.from < today && today <= addDays(window.to, 7)
    return overdue ? [{ kind, error: null }] : []
  })
