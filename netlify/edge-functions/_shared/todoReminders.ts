// Emails the board the event reminders that have come due, all in one email. Run by the daily job.
import { REMINDER_PREFIX } from '../../../src/lib/eventReminders.ts'
import { resend } from './castingSend.ts'

const BOARD_EMAIL = 'velvet.gbg@gmail.com'

interface DueTodo {
  id: string
  title: string
  due_date: string
  events: { title: string; status: string | null; event_start: string | null } | null
}

export const runTodoReminders = async (env: Record<string, string | undefined>, today: string) => {
  const supabaseUrl = env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  const resendKey = env.RESEND_API_KEY
  if (!supabaseUrl || !serviceKey || !resendKey) {
    console.error('Event reminders: a setting is missing in Netlify.')
    return
  }
  const db = (path: string, init: RequestInit = {}) =>
    fetch(`${supabaseUrl}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
    })

  const res = await db(
    `todos?source=like.${REMINDER_PREFIX}*&is_done=is.false&reminded_at=is.null&due_date=lte.${today}&select=id,title,due_date,events(title,status,event_start)&order=due_date`
  )
  if (!res.ok) throw new Error(`The database answered ${res.status}.`)
  // Nothing for a show that is over or called off.
  const due = ((await res.json()) as DueTodo[]).filter(
    (todo) =>
      todo.events?.status !== 'cancelled' && (todo.events?.event_start ?? '').slice(0, 10) >= today
  )
  if (due.length === 0) return

  const sent = await resend(
    resendKey,
    '/emails',
    {
      from: 'Tip the Velvet <info@tipthevelvet.nu>',
      to: [BOARD_EMAIL],
      subject:
        due.length === 1 ? `Påminnelse: ${due[0].title}` : `${due.length} påminnelser inför showen`,
      text: [
        ...due.map((todo) => `• ${todo.events!.title}: ${todo.title} (${todo.due_date})`),
        '',
        'Bocka av dem på dashboarden när de är klara: https://tipthevelvet.nu/admin',
      ].join('\n'),
    },
    `todo-reminders-${today}`
  )
  if (!sent.ok) throw new Error(`Resend answered ${sent.status}.`)

  const marked = await db(`todos?id=in.(${due.map((t) => t.id).join(',')})`, {
    method: 'PATCH',
    body: JSON.stringify({ reminded_at: new Date().toISOString() }),
  })
  if (!marked.ok) console.error('Event reminders: could not mark as sent:', marked.status)
}
