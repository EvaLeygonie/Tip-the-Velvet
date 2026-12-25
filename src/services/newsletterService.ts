export type MailingList = 'newsletter' | 'casting'
export type SubscribeResult =
  | 'subscribed'
  | 'subscribed_without_mail'
  | 'already_subscribed'
  | 'confirm_needed'

// quiet skips the welcome email, for places that already send a confirmation of their own
export const subscribeToList = async (
  email: string,
  language: string,
  list: MailingList,
  quiet = false,
  proof: { token: string | null; trap: string } = { token: null, trap: '' }
): Promise<SubscribeResult> => {
  const response = await fetch('/api/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, language, list, quiet, ...proof }),
  })
  const data = await response.json()

  if (!response.ok) {
    if (data.error === 'already_subscribed') return 'already_subscribed'
    throw new Error(data.error || 'Subscription failed')
  }
  if (data.confirmNeeded) return 'confirm_needed'
  return data.mailSent === false ? 'subscribed_without_mail' : 'subscribed'
}
