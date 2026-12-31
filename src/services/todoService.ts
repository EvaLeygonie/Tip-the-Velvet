import { supabase } from '@/lib/supabase'
import type { Todo, CreateTodoInput } from '@/types/types'
import { plannedReminders, REMINDER_PREFIX } from '@/lib/eventReminders'
import { getCastingAuto } from '@/services/castingNewsService'

const CASTING_MAIL_SOURCE = 'casting_mail'

// Org-wide tasks (e.g. "print a banner", "do our taxes") have event_id: null; per-event
// tasks (e.g. "pick up prize from Bouvardia") carry the event's id. One table, one shape —
// the Dashboard splits them into two lists purely by filtering on that one field.
export const getTodos = async (): Promise<Todo[]> => {
  const { data, error } = await supabase
    .from('todos')
    .select('*')
    .order('created_at', { ascending: true })

  if (error) throw error
  return data || []
}

// Completing a recurring todo (e.g. "Do our taxes") renews it for next year immediately,
// instead of leaving it sitting "done" in the list until its date comes back around a year
// later — direct feedback 2026-09-22 that the original design (roll forward once the old
// date passed, whether or not it had been done) reactivated it as a live pending item up to
// a year before it was actually relevant again. TodoListCard.tsx's own dormancy filter is
// the other half of this: a recurring todo whose due_date is still far off stays hidden from
// the list entirely, only reappearing once it's actually approaching.
export const renewRecurringTodo = async (id: string, dueDate: string): Promise<string> => {
  const [y, m, d] = dueDate.split('-').map(Number)
  const nextDue = new Date(Date.UTC(y + 1, m - 1, d)).toISOString().slice(0, 10)
  const { error } = await supabase
    .from('todos')
    .update({ due_date: nextDue, is_done: false })
    .eq('id', id)
  if (error) throw error
  return nextDue
}

// display_order only means anything for tasks with no due_date — a task with a deadline
// always sorts by that date (no arrows, nothing to override); tasks with none form their own
// manually-orderable group underneath, since mixing "sorted by date" and "sorted by hand" in
// one list made moving a dated item look wrong (its visible date no longer matched its
// position). Direct feedback, 2026-09-20. The Dashboard computes the actual order value
// (append-to-end of the dateless group) since that needs to see sibling rows.
export const createTodo = async (input: CreateTodoInput): Promise<Todo> => {
  const { data, error } = await supabase.from('todos').insert(input).select().single()

  if (error) throw error
  return data
}

export const setTodoDone = async (id: string, isDone: boolean): Promise<void> => {
  const { error } = await supabase.from('todos').update({ is_done: isDone }).eq('id', id)

  if (error) throw error
}

// General-purpose update — used both by the inline per-row date picker (due_date, plus a new
// display_order whenever the date is being cleared back into the dateless group) and by the
// edit modal (title/due_date/details together).
export const updateTodo = async (
  id: string,
  patch: Partial<Pick<Todo, 'title' | 'due_date' | 'details' | 'display_order' | 'is_recurring'>>
): Promise<void> => {
  const { error } = await supabase.from('todos').update(patch).eq('id', id)

  if (error) throw error
}

// The up/down arrows' one write — a plain value swap between two adjacent rows, same shape
// as updatePerformerActOrder on the Show Planning tab. Only ever called among the dateless
// group.
export const setTodoOrder = async (id: string, displayOrder: number): Promise<void> => {
  const { error } = await supabase
    .from('todos')
    .update({ display_order: displayOrder })
    .eq('id', id)

  if (error) throw error
}

export const deleteTodo = async (id: string): Promise<void> => {
  const { error } = await supabase.from('todos').delete().eq('id', id)

  if (error) throw error
}

// Clears a whole event's checklist at once — used once the event is over and its leftover
// tasks no longer matter. To-dos made from guest feedback (source 'feedback') live in the
// Dashboard's own Feedback section and are not part of this list, so they are left alone.
export const deleteTodosForEvent = async (eventId: string): Promise<void> => {
  const { error } = await supabase
    .from('todos')
    .delete()
    .eq('event_id', eventId)
    .or(`source.is.null,source.like.${CASTING_MAIL_SOURCE}*`)

  if (error) throw error
}

export interface CastingMailLabels {
  open: string
  reminder: string
  closed: string
  details: string
}

const shiftDate = (isoDate: string, days: number): string => {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export const castingMailLabels = (t: (sv: string, eng: string) => string): CastingMailLabels => ({
  open: t('Mejla casting-listan: casting call öppnar', 'Email the casting list: casting opens'),
  reminder: t('Mejla casting-listan: en vecka kvar', 'Email the casting list: one week left'),
  closed: t('Mejla casting-listan: casting call stängd', 'Email the casting list: casting closed'),
  details: t(
    'Skicka från Mailchimp till taggen "Casting": https://www.tipthevelvet.nu/casting-call',
    'Send from Mailchimp to the tag "Casting": https://www.tipthevelvet.nu/casting-call'
  ),
})

// For when the emails are sent automatically. Done ones are kept, as the record of what went out.
export const removeOpenCastingMailTodos = async (eventId: string): Promise<void> => {
  const { error } = await supabase
    .from('todos')
    .delete()
    .eq('event_id', eventId)
    .eq('is_done', false)
    .like('source', `${CASTING_MAIL_SOURCE}%`)
  if (error) throw error
}

// The three emails to the Mailchimp casting list for an event's casting call: when it opens, one
// week before it closes, and the day after it closed. Called on every save of an event whose casting
// call is on, so the to-dos follow the dates in the editor: a missing one is created, and the date
// of one that isn't done yet is moved. Returns how many were created.
export const syncCastingMailTodos = async (
  eventId: string,
  dates: { start?: string | null; deadline?: string | null },
  labels: CastingMailLabels
): Promise<number> => {
  // Nothing to remember when the daily job sends them
  if (await getCastingAuto(eventId)) {
    await removeOpenCastingMailTodos(eventId)
    return 0
  }

  const today = new Date().toISOString().slice(0, 10)
  const wanted = [
    { source: CASTING_MAIL_SOURCE, title: labels.open, due: dates.start || today },
    dates.deadline && {
      source: `${CASTING_MAIL_SOURCE}_reminder`,
      title: labels.reminder,
      due: shiftDate(dates.deadline, -7),
    },
    dates.deadline && {
      source: `${CASTING_MAIL_SOURCE}_closed`,
      title: labels.closed,
      due: shiftDate(dates.deadline, 1),
    },
  ].filter((item) => item !== null && item !== '') as {
    source: string
    title: string
    due: string
  }[]

  const { data, error } = await supabase
    .from('todos')
    .select('id, source, due_date, is_done')
    .eq('event_id', eventId)
    .like('source', `${CASTING_MAIL_SOURCE}%`)
  if (error) throw error

  let created = 0
  for (const item of wanted) {
    const existing = data.find((row) => row.source === item.source)
    if (!existing) {
      await createTodo({
        title: item.title,
        details: labels.details,
        due_date: item.due,
        event_id: eventId,
        source: item.source,
      })
      created++
    } else if (!existing.is_done && existing.due_date !== item.due) {
      await updateTodo(existing.id, { due_date: item.due })
    }
  }
  return created
}

// The planning reminders for a show (see lib/eventReminders). Like the casting ones, they follow
// the dates in the event editor. One whose date has already passed is not created.
export const syncEventReminderTodos = async (
  eventId: string,
  event: { event_start?: string | null; ticket_release_date?: string | null },
  isSv: boolean
): Promise<number> => {
  const today = new Date().toISOString().slice(0, 10)
  const { data, error } = await supabase
    .from('todos')
    .select('id, source, due_date, is_done')
    .eq('event_id', eventId)
    .like('source', `${REMINDER_PREFIX}%`)
  if (error) throw error

  let created = 0
  for (const { stage, source, due } of plannedReminders(event)) {
    const existing = data.find((row) => row.source === source)
    if (!existing) {
      if (due < today) continue
      await createTodo({
        title: isSv ? stage.sv : stage.eng,
        due_date: due,
        event_id: eventId,
        source,
      })
      created++
    } else if (!existing.is_done && existing.due_date !== due) {
      // A moved date gets a new email.
      const { error: moveError } = await supabase
        .from('todos')
        .update({ due_date: due, reminded_at: null } as never)
        .eq('id', existing.id)
      if (moveError) throw moveError
    }
  }
  // The ticket date is in now, so that reminder is done.
  if (event.ticket_release_date) {
    const { error: doneError } = await supabase
      .from('todos')
      .update({ is_done: true })
      .eq('event_id', eventId)
      .eq('source', `${REMINDER_PREFIX}tickets`)
    if (doneError) throw doneError
  }
  return created
}
