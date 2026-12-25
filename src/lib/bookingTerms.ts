import type { BookingTerms, CastingApplication, CastingApplicationWithActs } from '@/types/types'
import { formatActList } from '@/lib/utils'

export interface TermsDraft {
  fee: number
  needsTravel: boolean
  travel: number
  needsAccom: boolean
  actIds: string[]
}

type AgreedSource = Pick<
  CastingApplicationWithActs,
  | 'proposed_fee'
  | 'requested_fee'
  | 'needs_travel_costs'
  | 'travel_cost_amount'
  | 'needs_accommodation'
  | 'casting_application_acts'
>

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id))

// What the draft changes compared with what is agreed today. Role is not part of it: it is
// saved directly and needs no approval.
export const diffTerms = (app: AgreedSource, draft: TermsDraft): BookingTerms => {
  const diff: BookingTerms = {}
  if (draft.fee !== Number(app.proposed_fee ?? app.requested_fee ?? 0)) diff.fee = draft.fee
  if (draft.needsTravel !== Boolean(app.needs_travel_costs)) diff.needs_travel = draft.needsTravel
  const travel = draft.needsTravel ? draft.travel : 0
  const agreedTravel = app.needs_travel_costs ? Number(app.travel_cost_amount) || 0 : 0
  if (travel !== agreedTravel) diff.travel = travel
  if (draft.needsAccom !== Boolean(app.needs_accommodation))
    diff.needs_accommodation = draft.needsAccom
  const agreedActs = app.casting_application_acts.filter((a) => a.is_selected).map((a) => a.id)
  if (!sameIds(draft.actIds, agreedActs)) diff.act_ids = draft.actIds
  return diff
}

// The changes that normally want the artist's approval (travel and accommodation don't).
export const needsApproval = (terms: BookingTerms) =>
  terms.fee !== undefined || terms.act_ids !== undefined

export interface TermsChange {
  label: string
  from: string
  to: string
}

// "Fee: 1500 SEK -> 2800 SEK" lines, for the admin row, the artist's page and the email.
export const describeChanges = (
  app: Pick<
    CastingApplication,
    | 'proposed_fee'
    | 'requested_fee'
    | 'needs_travel_costs'
    | 'travel_cost_amount'
    | 'needs_accommodation'
  >,
  acts: { id: string; act_title: string; is_selected: boolean }[],
  terms: BookingTerms,
  isSv: boolean
): TermsChange[] => {
  const yesNo = (v: boolean) => (v ? (isSv ? 'Ja' : 'Yes') : isSv ? 'Nej' : 'No')
  const changes: TermsChange[] = []

  if (terms.fee !== undefined) {
    changes.push({
      label: isSv ? 'Gage' : 'Fee',
      from: `${app.proposed_fee ?? app.requested_fee ?? 0} SEK`,
      to: `${terms.fee} SEK`,
    })
  }
  if (terms.act_ids !== undefined) {
    const names = (ids: string[]) =>
      formatActList(
        acts.filter((a) => ids.includes(a.id)).map((a) => a.act_title),
        isSv
      )
    changes.push({
      label: isSv ? 'Akter' : 'Acts',
      from: names(acts.filter((a) => a.is_selected).map((a) => a.id)),
      to: names(terms.act_ids),
    })
  }
  if (terms.travel !== undefined || terms.needs_travel !== undefined) {
    const agreed = app.needs_travel_costs ? Number(app.travel_cost_amount) || 0 : 0
    const needs = terms.needs_travel ?? Boolean(app.needs_travel_costs)
    const next = needs ? (terms.travel ?? agreed) : 0
    changes.push({
      label: isSv ? 'Reseersättning' : 'Travel',
      from: `${agreed} SEK`,
      to: `${next} SEK`,
    })
  }
  if (terms.needs_accommodation !== undefined) {
    changes.push({
      label: isSv ? 'Boende' : 'Accommodation',
      from: yesNo(Boolean(app.needs_accommodation)),
      to: yesNo(terms.needs_accommodation),
    })
  }
  return changes
}

export const buildChangeMail = (
  app: CastingApplicationWithActs,
  terms: BookingTerms,
  eventTitle: string
) => {
  const isSv = app.language === 'sv'
  const link = `https://tipthevelvet.nu/casting/confirm/${app.id}?token=${app.access_token}`
  const lines = describeChanges(app, app.casting_application_acts, terms, isSv)
    .map((c) => `• ${c.label}: ${c.from} → ${c.to}`)
    .join('\n')
  return {
    subject: isSv ? `Ändrat erbjudande – ${eventTitle}` : `Updated offer – ${eventTitle}`,
    body: isSv
      ? `Vi skulle vilja ändra din bokning till ${eventTitle}:\n\n${lines}\n\nGodkänn ändringen här:\n${link}\n\nDin bokning gäller som tidigare tills du har godkänt. Har du frågor, svara bara på det här mailet.`
      : `We would like to change your booking for ${eventTitle}:\n\n${lines}\n\nYou can accept the change here:\n${link}\n\nYour booking stays as it is until you accept. If you have questions, just reply to this email.`,
  }
}

export const CHANGE_REMINDER_DAYS = 7

// Changes the artist has had for a week without answering, longest waiting first.
export const unansweredChanges = <
  T extends Pick<CastingApplication, 'booking_status' | 'pending_terms'>,
>(
  applications: T[],
  now = Date.now()
) =>
  applications
    .flatMap((application) => {
      const since = application.pending_terms?.requested_at
      if (application.booking_status !== 'confirmed' || !since) return []
      const days = Math.floor((now - new Date(since).getTime()) / 86_400_000)
      return days >= CHANGE_REMINDER_DAYS ? [{ application, days }] : []
    })
    .sort((a, b) => b.days - a.days)
