// Signed unsubscribe links, so nobody can take someone else off the list by guessing their address.
// Signed with the Mailchimp key, which only the server has.
import { createHmac, timingSafeEqual } from 'node:crypto'

export const sign = (email: string, secret: string) =>
  createHmac('sha256', secret).update(`casting-unsubscribe:${email.toLowerCase()}`).digest('hex')

export const unsubscribeUrl = (email: string, secret: string) =>
  `https://www.tipthevelvet.nu/api/casting-unsubscribe?e=${encodeURIComponent(email)}&s=${sign(email, secret)}`

export const isValidSignature = (email: string, signature: string, secret: string) => {
  const expected = Buffer.from(sign(email, secret))
  const given = Buffer.from(signature)
  return given.length === expected.length && timingSafeEqual(given, expected)
}
