// The look of a casting call email. Used by the send function and by the admin preview, so what
// the board previews is what gets sent.
import { renderEmailHtml } from './emailLayout.ts'

export const CASTING_NEWS_KINDS = ['open', 'reminder', 'closed'] as const
export type CastingNewsKind = (typeof CASTING_NEWS_KINDS)[number]

// 'both' is for contacts whose language we don't know: Swedish first, then English
export type MailLanguage = 'sv' | 'en' | 'both'

export interface CastingNewsContent {
  subjectSv: string
  subjectEng: string
  bodySv: string
  bodyEng: string
}

export const CASTING_PAGE_URL = 'https://www.tipthevelvet.nu/casting-call'

// Mailchimp leaves the language empty for people who signed up before we saved it
export const mailLanguageFor = (mailchimpLanguage: string | undefined): MailLanguage =>
  !mailchimpLanguage ? 'both' : mailchimpLanguage.startsWith('sv') ? 'sv' : 'en'

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const textToHtml = (text: string) =>
  escapeHtml(text.trim())
    .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" style="color: #d4af37;">${url}</a>`)
    .replace(/\n/g, '<br />')

const button = (label: string) =>
  `<p style="text-align: center; margin: 28px 0 0;"><a href="${CASTING_PAGE_URL}" style="display: inline-block; background-color: #d4af37; color: #141111; padding: 12px 28px; border-radius: 4px; text-decoration: none; font-weight: bold; letter-spacing: 1px;">${label}</a></p>`

export const renderCastingNews = (
  content: CastingNewsContent,
  kind: CastingNewsKind,
  language: MailLanguage,
  unsubscribeUrl: string
): { subject: string; html: string } => {
  const section = (isSv: boolean) =>
    textToHtml(isSv ? content.bodySv : content.bodyEng) +
    (kind === 'closed' ? '' : button(isSv ? 'Sök här' : 'Apply here'))

  const bodyHtml =
    language === 'both'
      ? `<p style="margin: 0 0 20px; font-style: italic;">English below</p>${section(true)}<p style="margin: 36px 0 20px; text-align: center; color: #d4af37;">✦ ✦ ✦</p>${section(false)}`
      : section(language === 'sv')

  const subject =
    language === 'both'
      ? `${content.subjectSv} / ${content.subjectEng}`
      : language === 'sv'
        ? content.subjectSv
        : content.subjectEng

  const unsubscribeText =
    language === 'sv'
      ? 'Sluta få mejl om casting calls'
      : language === 'en'
        ? 'Stop receiving casting call emails'
        : 'Sluta få mejl om casting calls / Stop receiving casting call emails'

  const html = renderEmailHtml({
    subject: escapeHtml(subject),
    greetingHtml: language === 'sv' ? 'Hej!' : language === 'en' ? 'Hi!' : 'Hej! / Hi!',
    bodyHtml,
    isSv: language === 'sv',
    footerHtml: `<p style="font-size: 12px; margin: 12px 0 0;"><a href="${unsubscribeUrl}" style="color: #8a7d7d;">${unsubscribeText}</a></p>`,
  })
  return { subject, html }
}
