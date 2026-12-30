// Show-night warnings and lists.

export const ENTRANCE_KEY = 'text:entrance-lift-accessibility-security'
// The entry code usually arrives the day before the show.
export const DOOR_CODE_WARNING_DAYS = 2

export const daysUntil = (date: string, today: string): number =>
  Math.round(
    (Date.parse(`${date.slice(0, 10)}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000
  )

export interface ShowNightEvent {
  id: string
  title: string
  event_start: string | null
  door_code: string | null
}

// Shows that are close and still have no entry code.
export const missingDoorCodes = (events: ShowNightEvent[], today: string): ShowNightEvent[] =>
  events.filter((event) => {
    if (!event.event_start || event.door_code) return false
    const days = daysUntil(event.event_start, today)
    return days >= 0 && days <= DOOR_CODE_WARNING_DAYS
  })

export interface ThankYouNames {
  performers: string[]
  entertainers: string[]
  technicians: string[]
  photographers: string[]
  stageKittens: string[]
  volunteers: string[]
  organizers: string[]
  sponsors: string[]
}

// The host's list at the end of the show: one heading per group, each name once per group.
export const thankYouText = (names: ThankYouNames, isSv: boolean): string => {
  const headings: [keyof ThankYouNames, string, string][] = [
    ['performers', 'Artister', 'Performers'],
    ['entertainers', 'Underhållning', 'Entertainment'],
    ['technicians', 'Teknik', 'Tech'],
    ['photographers', 'Foto', 'Photography'],
    ['stageKittens', 'Stage kittens', 'Stage kittens'],
    ['volunteers', 'Volontärer och dörr', 'Volunteers and door'],
    ['organizers', 'Arrangörer', 'Organisers'],
    ['sponsors', 'Sponsorer', 'Sponsors'],
  ]
  return headings
    .flatMap(([key, sv, eng]) => {
      const list = [...new Set(names[key].map((n) => n.trim()).filter(Boolean))]
      return list.length ? [`${isSv ? sv : eng}\n${list.join(', ')}`] : []
    })
    .join('\n\n')
}
