// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest'
import { addToList } from '../../netlify/edge-functions/_shared/mailchimp'

const reply = (status: number, body: unknown = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status })

const run = async (...replies: Response[]) => {
  const fetchMock = vi.fn()
  replies.forEach((r) => fetchMock.mockResolvedValueOnce(r))
  vi.stubGlobal('fetch', fetchMock)
  const result = await addToList('key-us1', 'aud', 'A@Example.com', 'casting')
  const calls = fetchMock.mock.calls.map(([, init]) => [
    init.method,
    init.body ? JSON.parse(init.body) : undefined,
  ])
  return { result, calls }
}

afterEach(() => vi.unstubAllGlobals())

describe('addToList', () => {
  it('creates a new member with the tag', async () => {
    const { result, calls } = await run(reply(404), reply(200))
    expect(result).toBe('added')
    expect(calls[1]).toEqual([
      'POST',
      { email_address: 'A@Example.com', status: 'subscribed', tags: ['Casting'] },
    ])
  })

  it('only adds the tag to an existing subscriber', async () => {
    const member = { status: 'subscribed', tags: [{ name: 'Newsletter' }] }
    const { result, calls } = await run(reply(200, member), reply(204))
    expect(result).toBe('added')
    expect(calls).toHaveLength(2)
  })

  it('changes nothing when already on the list', async () => {
    const member = { status: 'subscribed', tags: [{ name: 'Casting' }] }
    const { result, calls } = await run(reply(200, member))
    expect(result).toBe('already_on_list')
    expect(calls).toHaveLength(1)
  })

  it('asks an unsubscribed person to confirm instead of re-adding them', async () => {
    const member = { status: 'unsubscribed', tags: [] }
    const { result, calls } = await run(reply(200, member), reply(204), reply(200))
    expect(result).toBe('confirm_needed')
    expect(calls[2]).toEqual(['PATCH', { status: 'pending' }])
  })
})
