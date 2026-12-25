import { createHash } from 'node:crypto'

// One Mailchimp audience, split by tags: the newsletter is sent to one tag and casting call news
// to another. The names must match the tags in Mailchimp exactly.
// Someone who only wants casting news is added as non-subscribed ('transactional' in the API):
// Mailchimp then can't send them marketing emails, so a newsletter can't reach them by mistake.
export const LIST_TAGS = {
  newsletter: ['Newsletter'],
  casting: ['Casting'],
} as const
export type MailingList = keyof typeof LIST_TAGS

export type AddResult = 'added' | 'already_on_list' | 'confirm_needed'

interface Member {
  status?: string
  language?: string
  tags?: { name: string }[]
  detail?: string
}

export const addToList = async (
  apiKey: string,
  audienceId: string,
  email: string,
  list: MailingList,
  // The language the website was shown in when they signed up, saved on the Mailchimp contact
  siteLanguage?: string
): Promise<AddResult> => {
  const datacenter = apiKey.split('-')[1]
  const members = `https://${datacenter}.api.mailchimp.com/3.0/lists/${audienceId}/members`
  // Mailchimp identifies a member by the MD5 of the lowercased address
  const member = `${members}/${createHash('md5').update(email.toLowerCase()).digest('hex')}`
  const wanted: readonly string[] = LIST_TAGS[list]
  // The website says 'sv' or 'eng', Mailchimp says 'sv' or 'en'
  const language = siteLanguage ? (siteLanguage === 'sv' ? 'sv' : 'en') : undefined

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
    await request(members, 'POST', {
      email_address: email,
      status: list === 'casting' ? 'transactional' : 'subscribed',
      tags: wanted,
      language,
    })
    return 'added'
  }

  // Non-subscribed people are on the casting list already; for the newsletter they opt in now
  const nonSubscribed = existing.data.status === 'transactional'
  const subscribed = existing.data.status === 'subscribed' || (nonSubscribed && list === 'casting')
  const missing = wanted.filter((tag) => !existing.data.tags?.some((t) => t.name === tag))
  // The newest choice wins
  if (language && existing.data.language !== language) {
    await request(member, 'PATCH', { language })
  }
  if (subscribed && missing.length === 0) return 'already_on_list'

  if (missing.length > 0) {
    await request(`${member}/tags`, 'POST', {
      tags: missing.map((name) => ({ name, status: 'active' })),
    })
  }
  if (subscribed) return 'added'

  if (nonSubscribed) {
    await request(member, 'PATCH', { status: 'subscribed' })
    return 'added'
  }

  // Someone who has unsubscribed (or never confirmed) is not silently re-added: 'pending' makes
  // Mailchimp email them a confirmation link.
  await request(member, 'PATCH', { status: 'pending' })
  return 'confirm_needed'
}
