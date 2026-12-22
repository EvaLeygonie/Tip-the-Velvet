// A casting call counts as "upcoming" while its start date (a plain YYYY-MM-DD) is still ahead.
// No start date means it is open as soon as the event is published.
export const todayIso = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

export const isCastingUpcoming = (start: string | null | undefined, today = todayIso()) =>
  !!start && start.slice(0, 10) > today
