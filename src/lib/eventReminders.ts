// The stages of planning a show that get a to-do with a date, and an email to the board when it
// comes due. Add a line here for a new reminder. No path aliases: the daily job uses this too.

export const REMINDER_PREFIX = 'stage_'

export interface ReminderStage {
  key: 'tickets' | 'food' | 'prints' | 'decor' | 'shifts'
  // Days before the show.
  daysBefore: number
  sv: string
  eng: string
}

export const REMINDER_STAGES: ReminderStage[] = [
  {
    key: 'tickets',
    daysBefore: 84,
    sv: 'Sätt datum för biljettsläpp och biljettlänk',
    eng: 'Set the ticket release date and ticket link',
  },
  { key: 'food', daysBefore: 21, sv: 'Beställ maten', eng: 'Order the food' },
  {
    key: 'prints',
    daysBefore: 7,
    sv: 'Skriv ut allt under "Att skriva ut"',
    eng: 'Print everything on "To print"',
  },
  { key: 'decor', daysBefore: 7, sv: 'Välj dekorationer', eng: 'Choose the decorations' },
  {
    key: 'shifts',
    daysBefore: 7,
    sv: 'Organisera volontärpassen',
    eng: 'Organise the volunteer shifts',
  },
]

const shift = (isoDate: string, days: number): string => {
  const date = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export interface PlannedReminder {
  stage: ReminderStage
  source: string
  due: string
}

export const plannedReminders = (event: {
  event_start?: string | null
  ticket_release_date?: string | null
}): PlannedReminder[] => {
  if (!event.event_start) return []
  return REMINDER_STAGES.filter(
    // Nothing to remind about once the ticket date is in.
    (stage) => !(stage.key === 'tickets' && event.ticket_release_date)
  ).map((stage) => ({
    stage,
    source: `${REMINDER_PREFIX}${stage.key}`,
    due: shift(event.event_start!, -stage.daysBefore),
  }))
}
