import type { EventPayable, PayableFile } from '@/types/types'

// What an artist filled in on their booking page about their own travel: whether they drive (the
// amount then covers fuel, with no receipt) and the receipts they uploaded.
export interface ArtistTravelInfo {
  byCar: boolean
  receipts: { id: string; name: string; url: string }[]
}

// A bill with the invoices and receipts attached to it (there can be several per bill). A travel
// row of an artist also carries what the artist uploaded themselves.
export type PayableWithFiles = EventPayable & { files: PayableFile[]; artist?: ArtistTravelInfo }

// One file on a bill, whoever added it: the board (private bucket) or the artist (a link).
export interface RowFile {
  id: string
  name: string
  origin: 'board' | 'artist'
  path?: string
  url?: string
  file?: PayableFile
}

export const rowFiles = (row: PayableWithFiles): RowFile[] => [
  ...row.files.map((f) => ({
    id: f.id,
    name: f.name ?? f.path,
    origin: 'board' as const,
    path: f.path,
    file: f,
  })),
  ...(row.artist?.receipts ?? []).map((r) => ({
    id: `artist-${r.id}`,
    name: r.name,
    origin: 'artist' as const,
    url: r.url,
  })),
]

// The Economy page's "One event" tab: every bill to pay out after a show. Pure helpers only
// (no Supabase, no React), so the rules below can be tested on their own.

export type PayableSection =
  | 'artists'
  | 'staff'
  | 'venue'
  | 'decor'
  | 'print'
  | 'transport'
  | 'other'

export interface PayableSectionInfo {
  key: PayableSection
  sv: string
  eng: string
  // The short gold badge before the name of a row that has no label of its own
  badgeSv: string
  badgeEng: string
  // Shown under the title while the section is empty
  emptySv: string
  emptyEng: string
}

export const PAYABLE_SECTIONS: PayableSectionInfo[] = [
  {
    key: 'artists',
    sv: 'Artister',
    eng: 'Artists',
    badgeSv: 'Artist',
    badgeEng: 'Artist',
    emptySv: 'Inga artister i line-upen än.',
    emptyEng: 'No artists in the lineup yet.',
  },
  {
    key: 'staff',
    sv: 'Personal',
    eng: 'Staff and crew',
    badgeSv: 'Personal',
    badgeEng: 'Staff',
    emptySv: 'Ingen betald personal än.',
    emptyEng: 'No paid staff yet.',
  },
  {
    key: 'venue',
    sv: 'Lokal',
    eng: 'Venue',
    badgeSv: 'Lokal',
    badgeEng: 'Venue',
    emptySv: 'Ingen lokal vald för eventet.',
    emptyEng: 'No venue chosen for the event.',
  },
  {
    key: 'decor',
    sv: 'Dekorationer och extra',
    eng: 'Decorations and extras',
    badgeSv: 'Dekor',
    badgeEng: 'Decor',
    emptySv: 'Lägg till kvitton för dekor, kostym, godis och annat extra.',
    emptyEng: 'Add receipts for decor, costume, sweets and other extras.',
  },
  {
    key: 'print',
    sv: 'Tryck',
    eng: 'Printing',
    badgeSv: 'Tryck',
    badgeEng: 'Printing',
    emptySv: 'Lägg till tryckkostnader, till exempel affischer och skyltar.',
    emptyEng: 'Add printing costs, such as posters and signs.',
  },
  {
    key: 'transport',
    sv: 'Transport',
    eng: 'Transport',
    badgeSv: 'Transport',
    badgeEng: 'Transport',
    emptySv: 'Lägg till resor, till exempel Uber hem med packningen.',
    emptyEng: 'Add trips, such as the Uber home with the packing.',
  },
  {
    key: 'other',
    sv: 'Övrigt',
    eng: 'Other',
    badgeSv: 'Övrigt',
    badgeEng: 'Other',
    emptySv: 'Allt annat som ska betalas.',
    emptyEng: 'Anything else that has to be paid.',
  },
]

export type PaymentRoute = 'invoice' | 'receipt' | 'card' | 'private'

export const PAYMENT_ROUTES: { key: PaymentRoute; sv: string; eng: string }[] = [
  { key: 'invoice', sv: 'Faktura', eng: 'Invoice' },
  { key: 'receipt', sv: 'Kvitto (betalas tillbaka)', eng: 'Receipt (to repay)' },
  { key: 'card', sv: 'Föreningens bankkort', eng: 'Organisation bank card' },
  { key: 'private', sv: 'Privat betalning, max 999 kr', eng: 'Personal payment, up to 999 kr' },
]

// Artists, the venue and paid staff send invoices; everything else is bought by someone and repaid
// against a receipt.
const INVOICE_SECTIONS = ['artists', 'staff', 'venue']

// The route a row follows: what was chosen, or else a sensible default. The two old invoice kinds
// count as invoice. A row that already has someone to repay is a receipt.
export const effectiveRoute = (
  row: Pick<EventPayable, 'payment_route' | 'section' | 'advanced_by'>
): PaymentRoute => {
  const saved = row.payment_route
  if (saved === 'invoice' || saved === 'company_invoice' || saved === 'frilansfinans') {
    return 'invoice'
  }
  if (saved === 'receipt' || saved === 'card' || saved === 'private') return saved
  if (row.advanced_by?.trim()) return 'receipt'
  return INVOICE_SECTIONS.includes(row.section) ? 'invoice' : 'receipt'
}

// A private person can only be paid up to this amount without an invoice (the "Mall betalning
// max 999" template). Above it the row needs an invoice.
export const PRIVATE_PAYMENT_LIMIT = 999

export const exceedsPrivateLimit = (route: string | null, amount: number | null): boolean =>
  route === 'private' && amount !== null && amount > PRIVATE_PAYMENT_LIMIT

// Roles that normally are paid, so they get a row even when no fee has been entered yet. A fee of
// 0 on the staffing row always wins and means "not paid". The door is not on this list: it is
// often unpaid, so it only gets a row once a fee above 0 is set. Volunteers, stage kittens and
// board members work the same way.
export const ALWAYS_PAID_STAFF_ROLES = ['photographer', 'technician', 'dj', 'entertainment']

//=== WHAT THE SYSTEM ALREADY KNOWS ===//

export interface PayableSources {
  performers: {
    id: string
    name: string
    role: string
    fee: number | null
    travel: number | null
    order: number
  }[]
  staff: {
    // event_staff_volunteers.id: one row per role, so someone with two roles is two rows
    id: string
    name: string
    role: string
    fee: number | null
    // The person's standing rate on their contact card, used when the event row has none
    standingFee: number | null
  }[]
  venue: { id: string; name: string; price: number | null } | null
}

// A person's job and their travel are paid separately, so each is its own row. The travel row
// has the same source_id as the job row and a source_type ending in "_travel".
export type PayableSourceType =
  | 'performer'
  | 'performer_travel'
  | 'staff'
  | 'staff_travel'
  | 'venue'
  | 'standard'

export interface ExpectedPayable {
  section: PayableSection
  source_type: PayableSourceType
  source_id: string
  label: string
  // The gold tag under the name: the person's role
  tag: string | null
  note: string | null
  agreed_amount: number | null
  sort_order: number
}

const ROLE_TAG: Record<string, string> = {
  host: 'Host',
  headliner: 'Headliner',
  performer: 'Performer',
  photographer: 'Photographer',
  technician: 'Technician',
  doorman: 'Door',
  dj: 'DJ',
  entertainment: 'Entertainment',
  other: 'Other',
  volunteer: 'Volunteer',
  stage_kitten: 'Stage kitten',
  board: 'Board',
}

// The Uber home used to be added to every event. It is a row the board adds by hand now, since the
// way home varies; old Uber rows are tidied up by planPayablesSync.
export const UBER_SOURCE_ID = 'uber-after-show'

export const TRAVEL_SUFFIX = '_travel'
export const isTravelRow = (row: { source_type: string | null }): boolean =>
  row.source_type !== null && row.source_type.endsWith(TRAVEL_SUFFIX)

// Sections where each line is a person, and so has both a job and a travel slot
export const PERSON_SECTIONS: PayableSection[] = ['artists', 'staff']
const PERSON_SOURCE_TYPES = ['performer', 'staff']

export const expectedPayables = (sources: PayableSources): ExpectedPayable[] => {
  const rows: ExpectedPayable[] = []

  for (const p of sources.performers) {
    const fee = p.fee ?? 0
    const travel = p.travel ?? 0
    if (fee <= 0 && travel <= 0) continue
    const tag = ROLE_TAG[p.role] ?? null
    rows.push({
      section: 'artists',
      source_type: 'performer',
      source_id: p.id,
      label: p.name,
      tag,
      note: null,
      agreed_amount: fee > 0 ? fee : null,
      sort_order: p.order * 2,
    })
    if (travel > 0) {
      rows.push({
        section: 'artists',
        source_type: 'performer_travel',
        source_id: p.id,
        label: p.name,
        tag,
        note: null,
        agreed_amount: travel,
        sort_order: p.order * 2 + 1,
      })
    }
  }

  let staffOrder = 0
  for (const s of sources.staff) {
    const amount = s.fee ?? s.standingFee
    // 0 means unpaid, whatever the role
    if (amount === 0) continue
    const paid = (amount ?? 0) > 0
    if (!paid && !ALWAYS_PAID_STAFF_ROLES.includes(s.role)) continue
    rows.push({
      section: 'staff',
      source_type: 'staff',
      source_id: s.id,
      label: s.name,
      tag: ROLE_TAG[s.role] ?? null,
      note: null,
      agreed_amount: paid ? amount : null,
      sort_order: staffOrder++ * 2,
    })
  }

  if (sources.venue) {
    rows.push({
      section: 'venue',
      source_type: 'venue',
      source_id: sources.venue.id,
      label: `Venue: ${sources.venue.name}`,
      tag: 'Venue',
      note: sources.venue.price ? 'Standard rate from Contacts. Change it to the invoice.' : null,
      agreed_amount: sources.venue.price,
      sort_order: 0,
    })
  }

  return rows
}

//=== KEEPING STORED ROWS IN STEP ===//

type StoredPayable = Pick<
  EventPayable,
  | 'id'
  | 'source_type'
  | 'source_id'
  | 'label'
  | 'tag'
  | 'note'
  | 'amount'
  | 'agreed_amount'
  | 'paid_on'
> & {
  dismissed?: boolean
  // Invoices and receipts on the row; a row with files is never removed
  fileCount?: number
}

export interface PayablePatch {
  label: string
  tag: string | null
  note: string | null
  agreed_amount: number | null
  amount?: number | null
}

export interface PayableSyncPlan {
  insert: ExpectedPayable[]
  update: { id: string; patch: PayablePatch }[]
  // Ids of rows the system made that it no longer expects and nobody has touched
  remove: string[]
  // Old standard Uber rows someone has used: kept, but turned into rows the board owns
  convert: string[]
}

const sourceKey = (type: string | null, id: string | null) => `${type}:${id}`

const sameNumber = (a: number | null, b: number | null) =>
  (a === null && b === null) || (a !== null && b !== null && Number(a) === Number(b))

// The first version of this page wrote the role and "Fee x kr + travel y kr" into the note. Those
// lines now live in the tag and the two amounts, so they are cleared; anything the board wrote
// themselves stays.
const GENERATED_NOTE =
  /^(?:(?:Host|Headliner|Photographer|Light and sound technician|Door|DJ|Entertainment|Other|Volunteer|Stage kitten|Board)\.?\s*)?(?:Fee \d+ kr \+ travel \d+ kr)?$/
export const isGeneratedNote = (note: string | null): boolean =>
  note !== null && note !== '' && GENERATED_NOTE.test(note.trim())

// Compares what the system knows now with the rows already stored. New things get a row.
// A row whose source changed follows it, unless it is already paid (history stays as it was)
// or the board typed their own amount (an invoice that differs from the agreed one stays).
export const planPayablesSync = (
  expected: ExpectedPayable[],
  stored: StoredPayable[]
): PayableSyncPlan => {
  const byKey = new Map(stored.map((r) => [sourceKey(r.source_type, r.source_id), r]))
  const plan: PayableSyncPlan = { insert: [], update: [], remove: [], convert: [] }

  // The standard Uber row is gone: an unused one is removed, a used one becomes a row of the board's own.
  const isLegacyUber = (r: StoredPayable) =>
    r.source_type === 'standard' && r.source_id === UBER_SOURCE_ID
  for (const r of stored.filter(isLegacyUber)) {
    const unused =
      !r.paid_on && (r.fileCount ?? 0) === 0 && (r.amount === null || r.amount === r.agreed_amount)
    if (unused) plan.remove.push(r.id)
    else plan.convert.push(r.id)
  }

  for (const e of expected) {
    const existing = byKey.get(sourceKey(e.source_type, e.source_id))
    if (!existing) {
      plan.insert.push(e)
      continue
    }
    if (existing.paid_on) continue

    const labelChanged = existing.label !== e.label
    const tagChanged = existing.tag !== e.tag
    const agreedChanged = !sameNumber(existing.agreed_amount, e.agreed_amount)
    const oldGeneratedNote = isGeneratedNote(existing.note)
    // The venue's hint is the only note the page still writes itself.
    const noteChanged =
      (oldGeneratedNote && e.note === null) || (existing.note === null && e.note !== null)
    if (!labelChanged && !tagChanged && !agreedChanged && !noteChanged) continue

    const patch: PayablePatch = {
      label: e.label,
      tag: e.tag,
      note: noteChanged ? e.note : existing.note,
      agreed_amount: e.agreed_amount,
    }
    const followedAgreed =
      existing.amount === null || sameNumber(existing.amount, existing.agreed_amount)
    if (agreedChanged && followedAgreed) patch.amount = e.agreed_amount
    plan.update.push({ id: existing.id, patch })
  }

  // A row the system made for someone who no longer has a fee (the staffing row now says 0, the
  // person left the lineup) goes away, as long as nobody has paid it, typed their own amount or
  // attached a file. Travel rows the board added by hand have no agreed amount and are left alone.
  const expectedKeys = new Set(expected.map((e) => sourceKey(e.source_type, e.source_id)))
  for (const r of stored) {
    if (isLegacyUber(r) || r.dismissed || r.paid_on || (r.fileCount ?? 0) > 0) continue
    if (expectedKeys.has(sourceKey(r.source_type, r.source_id))) continue
    const systemMade =
      r.source_type === 'performer' ||
      r.source_type === 'staff' ||
      r.source_type === 'venue' ||
      (r.source_type === 'performer_travel' && r.agreed_amount !== null)
    const untouched = r.amount === null || sameNumber(r.amount, r.agreed_amount)
    if (systemMade && untouched) plan.remove.push(r.id)
  }

  return plan
}

//=== LINES: ONE PERSON, TWO PAYMENTS ===//

export interface PayableLine {
  // The row for the job (or the only row, for a venue, a receipt and so on)
  main: PayableWithFiles
  // The travel row of a person, when there is one
  travel: PayableWithFiles | null
  // Whether the line has the two slots (job and travel) at all
  hasTravelSlot: boolean
}

// Groups a section's rows into lines. A person's travel row joins the line of the same
// source_id; every other row is a line of its own.
export const buildLines = (rows: PayableWithFiles[], section: PayableSection): PayableLine[] => {
  const inSection = rows.filter((r) => r.section === section)
  const travelByKey = new Map(
    inSection
      .filter(isTravelRow)
      .map((r) => [`${r.source_type?.replace(TRAVEL_SUFFIX, '')}:${r.source_id}`, r])
  )
  const person = PERSON_SECTIONS.includes(section)
  return inSection
    .filter((r) => !isTravelRow(r))
    .map((main) => ({
      main,
      travel:
        main.source_type !== null && PERSON_SOURCE_TYPES.includes(main.source_type)
          ? (travelByKey.get(`${main.source_type}:${main.source_id}`) ?? null)
          : null,
      hasTravelSlot: person,
    }))
}

//=== STATUS AND TOTALS ===//

export type PayableStatus = 'awaiting' | 'invoice' | 'paid'

// Paid beats everything; an attached invoice or receipt means it is ready to pay.
export const payableStatus = (
  row: Pick<EventPayable, 'paid_on'>,
  fileCount: number
): PayableStatus => (row.paid_on ? 'paid' : fileCount > 0 ? 'invoice' : 'awaiting')

export interface PayableTotals {
  total: number
  paid: number
  outstanding: number
  rows: number
  paidRows: number
  // Rows still without an amount, so the total is known to be incomplete
  withoutAmount: number
}

const emptyTotals = (): PayableTotals => ({
  total: 0,
  paid: 0,
  outstanding: 0,
  rows: 0,
  paidRows: 0,
  withoutAmount: 0,
})

export const summarizePayables = (
  rows: Pick<EventPayable, 'amount' | 'paid_on' | 'dismissed' | 'section'>[]
): { all: PayableTotals; bySection: Record<string, PayableTotals> } => {
  const all = emptyTotals()
  const bySection: Record<string, PayableTotals> = {}
  for (const r of rows) {
    if (r.dismissed) continue
    const t = (bySection[r.section] ??= emptyTotals())
    for (const bucket of [all, t]) {
      const amount = Number(r.amount ?? 0)
      bucket.rows += 1
      bucket.total += amount
      if (r.paid_on) {
        bucket.paid += amount
        bucket.paidRows += 1
      }
      if (r.amount === null) bucket.withoutAmount += 1
    }
  }
  for (const bucket of [all, ...Object.values(bySection)]) {
    bucket.outstanding = bucket.total - bucket.paid
  }
  return { all, bySection }
}

// The one badge a closed row shows, worked out from its job and travel together.
export type LineBadge = 'awaiting' | 'invoice' | 'partial' | 'paid' | 'owed' | 'topay' | 'details'

export interface LineSummary {
  // Everything to pay on the line: the job and the travel added together
  total: number
  files: number
  badge: LineBadge
  // Who paid out of pocket and is still to be paid back, for the 'owed' badge
  repayName: string
  parts: PayableWithFiles[]
}

export const activeParts = (line: PayableLine): PayableWithFiles[] => [
  line.main,
  ...(line.travel && !line.travel.dismissed ? [line.travel] : []),
]

// Money still owed to someone who paid out of pocket shows before progress, since it is the thing
// to do; otherwise the badge follows how far the payments have come.
export const summarizeLine = (line: PayableLine): LineSummary => {
  const parts = activeParts(line)
  const total = parts.reduce((sum, p) => sum + Number(p.amount ?? 0), 0)
  const files = parts.reduce((sum, p) => sum + rowFiles(p).length, 0)
  // Someone paid out of pocket: the row is paid once the association has paid them back
  const owed = parts.find(
    (p) => !p.paid_on && p.advanced_by?.trim() && effectiveRoute(p) === 'receipt'
  )
  const paidCount = parts.filter((p) => p.paid_on).length

  let badge: LineBadge
  if (paidCount === parts.length) badge = 'paid'
  else if (owed) badge = 'owed'
  else if (paidCount > 0) badge = 'partial'
  // A personal payment or the association's own card needs no invoice. A personal payment still
  // needs the name of who is paid; then it waits for the payment.
  else if (parts.every((p) => ['private', 'card'].includes(effectiveRoute(p)))) {
    const needsPayee =
      parts.some((p) => effectiveRoute(p) === 'private') && !parts.some((p) => p.paid_to?.trim())
    badge = needsPayee ? 'details' : 'topay'
  } else badge = files > 0 ? 'invoice' : 'awaiting'

  return { total, files, badge, repayName: owed?.advanced_by?.trim() ?? '', parts }
}

// The tick on a closed row: marks every unpaid part of the line paid, or takes the marks away when
// all of it is already paid.
export const paidTogglePatches = (
  summary: LineSummary,
  today: string
): { id: string; patch: Pick<EventPayable, 'paid_on'> }[] => {
  const { parts } = summary
  if (parts.every((p) => p.paid_on))
    return parts.map((p) => ({ id: p.id, patch: { paid_on: null } }))
  return parts.filter((p) => !p.paid_on).map((p) => ({ id: p.id, patch: { paid_on: today } }))
}

// An invoice that is still to be paid and has a deadline: the earliest such deadline on a line, and
// how long is left. A week or less (or already past) counts as urgent.
export const URGENT_DAYS = 7

export const dueBadge = (
  line: PayableLine,
  today: string
): { dueOn: string; daysLeft: number; urgent: boolean } | null => {
  const dates = activeParts(line)
    .filter((p) => !p.paid_on && p.due_on && effectiveRoute(p) === 'invoice')
    .map((p) => p.due_on as string)
    .sort()
  if (dates.length === 0) return null
  const day = 24 * 60 * 60 * 1000
  const daysLeft = Math.round((Date.parse(dates[0]) - Date.parse(today)) / day)
  return { dueOn: dates[0], daysLeft, urgent: daysLeft <= URGENT_DAYS }
}

// The amount on a bill includes its VAT, so the VAT part is amount * rate / (100 + rate).
export const vatPart = (amount: number | null, rate: number | null): number | null =>
  amount == null || rate == null ? null : Math.round(((amount * rate) / (100 + rate)) * 100) / 100

// A typed amount ("1 250,50") as a number; empty or invalid text is null
export const parseAmount = (text: string): number | null => {
  const cleaned = text.replace(/\s/g, '').replace(',', '.')
  if (cleaned === '') return null
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export const formatKr = (amount: number): string =>
  `${Math.round(amount).toLocaleString('sv-SE')} kr`

// "2026-10-31" for today in the local time zone (a date input and the paid_on column both use it)
export const todayIso = (now: Date = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// ---- Overview of all shows ----------------------------------------------------------------

export interface OverviewEvent {
  id: string
  title: string
  event_start: string | null
  tickets_sold: number | null
  tickets_price: number | null
  ticket_payout: number | null
}

export type OverviewBill = Pick<
  EventPayable,
  'event_id' | 'section' | 'amount' | 'paid_on' | 'dismissed'
>

export interface OverviewRow {
  event: OverviewEvent
  income: number | null
  costs: number
  // null while no bill exists, so a show without costs entered never looks profitable
  result: number | null
  costsBySection: Record<string, number>
  bills: number
  unpaidBills: number
  billsWithoutAmount: number
}

// One row per show for the side-by-side view, newest first. A show is only given a result once it
// has both an income figure and at least one bill; anything less would be a misleading profit.
export const summarizeEvents = (events: OverviewEvent[], bills: OverviewBill[]): OverviewRow[] =>
  [...events]
    .sort((a, b) => (b.event_start ?? '').localeCompare(a.event_start ?? ''))
    .map((event) => {
      const own = bills.filter((b) => b.event_id === event.id && !b.dismissed)
      const costsBySection: Record<string, number> = {}
      for (const b of own) {
        costsBySection[b.section] = (costsBySection[b.section] ?? 0) + Number(b.amount ?? 0)
      }
      const costs = own.reduce((sum, b) => sum + Number(b.amount ?? 0), 0)
      const income = event.ticket_payout
      return {
        event,
        income,
        costs,
        result: income !== null && own.length > 0 ? income - costs : null,
        costsBySection,
        bills: own.length,
        unpaidBills: own.filter((b) => !b.paid_on).length,
        billsWithoutAmount: own.filter((b) => b.amount === null).length,
      }
    })

// A personal payment already made, on any event, as needed to warn about the yearly 999 kr limit.
export interface PersonalPayment {
  id: string
  paid_to: string | null
  paid_on: string | null
  amount: number | null
}

const nameKey = (name: string | null) => (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

// Every name once, for the autocomplete list.
export const payeeNames = (payments: PersonalPayment[]): string[] => {
  const names = new Map<string, string>()
  for (const p of payments) {
    if (nameKey(p.paid_to)) names.set(nameKey(p.paid_to), p.paid_to!.trim())
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'sv'))
}

// What this person has already been paid in the year, not counting the row being edited.
// null when nothing has been paid.
export const paidToInYear = (
  payments: PersonalPayment[],
  name: string,
  year: string,
  excludeId: string
): number | null => {
  const matches = payments.filter(
    (p) =>
      p.id !== excludeId &&
      nameKey(p.paid_to) === nameKey(name) &&
      nameKey(name) !== '' &&
      p.paid_on?.startsWith(year)
  )
  return matches.length ? matches.reduce((sum, p) => sum + (p.amount ?? 0), 0) : null
}
