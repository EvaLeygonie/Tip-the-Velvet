import { createHash } from 'node:crypto'

// One Mailchimp audience, split by tags: the newsletter is sent to one tag and casting call news
// to the other. The names must match the tags in Mailchimp exactly.
export const LIST_TAGS = { newsletter: 'Newsletter', casting: 'Casting' } as const
export type MailingList = keyof typeof LIST_TAGS

export type AddResult = 'added' | 'already_on_list' | 'confirm_needed'

interface Member {
  status?: string
  tags?: { name: string }[]
  detail?: string
}

export const addToList = async (
  apiKey: string,
  audienceId: string,
  email: string,
  list: MailingList
): Promise<AddResult> => {
  const datacenter = apiKey.split('-')[1]
  const members = `https://${datacenter}.api.mailchimp.com/3.0/lists/${audienceId}/members`
  // Mailchimp identifies a member by the MD5 of the lowercased address
  const member = `${members}/${createHash('md5').update(email.toLowerCase()).digest('hex')}`
  const tag = LIST_TAGS[list]

  const request = async (url: string, method = 'GET', body?: unknown) => {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Basic ${btoa(`anyuser:${apiKey}`)}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = res.status === 204 ? {} : ((await res.json()) as Member)
    if (!res.ok && !(method === 'GET' && res.status === 404)) {
      throw new Error((data as Member).detail || 'Mailchimp-anropet misslyckades.')
    }
    return { status: res.status, data: data as Member }
  }

  const existing = await request(member)

  if (existing.status === 404) {
    await request(members, 'POST', { email_address: email, status: 'subscribed', tags: [tag] })
    return 'added'
  }

  const subscribed = existing.data.status === 'subscribed'
  const tagged = existing.data.tags?.some((t) => t.name === tag)
  if (subscribed && tagged) return 'already_on_list'

  if (!tagged) {
    await request(`${member}/tags`, 'POST', { tags: [{ name: tag, status: 'active' }] })
  }
  if (subscribed) return 'added'

  // Someone who has unsubscribed (or never confirmed) is not silently re-added: 'pending' makes
  // Mailchimp email them a confirmation link.
  await request(member, 'PATCH', { status: 'pending' })
  return 'confirm_needed'
}
