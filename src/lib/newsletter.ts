// Puts several social posts together into one newsletter: all the Swedish first, then all the
// English, ready to paste into a Mailchimp text block.
import type { FixedMarketingPostType } from '@/services/marketingService'
import { toSmallCaps } from '@/lib/utils'

export type BlockId = FixedMarketingPostType | 'host_headliners'

export interface NewsletterPreset {
  id: string
  nameSv: string
  nameEng: string
  blocks: BlockId[]
  // The post whose date this email goes out with
  sendWith: FixedMarketingPostType
  subjectSv: string
  subjectEng: string
}

// The emails in the board's "Marknadsföringsmodell mail & posts"
export const NEWSLETTER_PRESETS: NewsletterPreset[] = [
  {
    id: 'announcement',
    nameSv: 'Event och casting call',
    nameEng: 'Event and casting call',
    blocks: ['save_the_date', 'casting_call_open'],
    sendWith: 'casting_call_open',
    subjectSv: 'Nästa show avslöjad',
    subjectEng: 'Our next show is here',
  },
  {
    id: 'tickets_soon',
    nameSv: 'Biljettsläpp om en vecka',
    nameEng: 'Tickets in one week',
    blocks: ['ticket_countdown'],
    sendWith: 'ticket_countdown',
    subjectSv: 'Biljetterna släpps om en vecka',
    subjectEng: 'Tickets out in one week',
  },
  {
    id: 'tickets_now',
    nameSv: 'Biljettsläpp nu',
    nameEng: 'Tickets are out',
    blocks: ['ticket_release'],
    sendWith: 'ticket_release',
    subjectSv: 'Biljetterna är släppta',
    subjectEng: 'Tickets are out now',
  },
  {
    id: 'venue',
    nameSv: 'Om lokalen',
    nameEng: 'About the venue',
    blocks: ['venue_rules'],
    sendWith: 'venue_rules',
    subjectSv: 'Bra att veta om lokalen',
    subjectEng: 'Good to know about the venue',
  },
  {
    id: 'host_headliners',
    nameSv: 'Host och headliners',
    nameEng: 'Host and headliners',
    blocks: ['host_headliners'],
    sendWith: 'artists_soon',
    subjectSv: 'Möt kvällens stjärnor',
    subjectEng: 'Meet the stars of the night',
  },
  {
    id: 'lineup',
    nameSv: 'Alla artister',
    nameEng: 'All the artists',
    blocks: ['artists_all_together'],
    sendWith: 'artists_all_together',
    subjectSv: 'Här är alla artister',
    subjectEng: 'The full lineup',
  },
  {
    id: 'extras',
    nameSv: 'Sponsorer, tävling och fotohörna',
    nameEng: 'Sponsors, contest and photo corner',
    blocks: ['sponsors_sales_table', 'contest', 'photo_corner'],
    sendWith: 'contest',
    subjectSv: 'Dräkttävling, fotohörna och sponsorer',
    subjectEng: 'Costume contest, photo corner and sponsors',
  },
  {
    id: 'schedule',
    nameSv: 'Kvällens schema',
    nameEng: "The evening's schedule",
    blocks: ['evening_schedule'],
    sendWith: 'evening_schedule',
    subjectSv: 'Kvällens schema',
    subjectEng: "The evening's schedule",
  },
  {
    id: 'reminder',
    nameSv: 'Påminnelse',
    nameEng: 'Reminder',
    blocks: ['lets_go', 'evening_schedule_reminder'],
    sendWith: 'lets_go',
    subjectSv: 'Snart ses vi',
    subjectEng: 'See you very soon',
  },
  {
    id: 'thanks',
    nameSv: 'Tack och bilder',
    nameEng: 'Thank you and photos',
    blocks: ['thank_you', 'photos_shared', 'evaluation'],
    sendWith: 'photos_shared',
    subjectSv: 'Tack för en fantastisk kväll',
    subjectEng: 'Thank you for a wonderful night',
  },
]

const SMALL_CAPS = new Map(
  Array.from('abcdefghijklmnopqrstuvwxyz')
    .map((letter) => [toSmallCaps(letter), letter] as const)
    .filter(([small, letter]) => small !== letter)
)

// The fancy letters from social posts can't be read by screen readers, so emails get plain ones
export const toPlainLetters = (text: string): string =>
  Array.from(text.normalize('NFKC'))
    .map((ch) => SMALL_CAPS.get(ch) ?? ch)
    .join('')
    // A title written in small caps comes out all lowercase
    .replace(/(^|\n)(\p{Ll})/gu, (_, start, letter) => start + letter.toUpperCase())

export interface Bilingual {
  sv: string
  eng: string
}

const isHashtagLine = (line: string) => /^(#\S+\s*)+$/.test(line.trim())
// Date, place and ticket link are at the top of the email, once
const isFooterLine = (line: string, title: string) =>
  /^(📆|📅|🗓|📍|🎟|🔗 Event:)/u.test(line.trim()) ||
  line.trim().toLowerCase() === title.toLowerCase()
const isCredits = (paragraph: string) => /^(🎭 Artister|🔥 Förshow|🖤 Sponsorer)/u.test(paragraph)

// Small capitals lose the title's own capital letters, so put the real title back
const restoreTitle = (text: string, title: string) =>
  text.replace(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu'), () => title)

const clean = (text: string, title: string) =>
  restoreTitle(text, title)
    .split(/\n{2,}/)
    .map((paragraph) =>
      paragraph
        .split('\n')
        .filter((line) => !isHashtagLine(line))
        .join('\n')
        .trim()
    )
    .filter((p) => p && !p.split('\n').every((line) => isFooterLine(line, title)))

// A post is written as "🇸🇪 … 🇬🇧 …". null when the flags are gone, e.g. after a hand edit
export const splitPost = (post: string, title: string): Bilingual | null => {
  const sv = post.indexOf('🇸🇪')
  const eng = post.indexOf('🇬🇧')
  if (sv < 0 || eng < sv) return null

  const intro = toPlainLetters(post.slice(0, sv))
  const plain = (from: number, to?: number) =>
    clean(toPlainLetters(post.slice(from + '🇸🇪'.length, to)), title)
  const swedish = plain(sv, eng)
  const english = plain(eng)
  const shared = english.filter(isCredits)

  return {
    sv: [...clean(intro, title), ...swedish, ...shared].join('\n\n'),
    eng: [...clean(intro, title), ...english].join('\n\n'),
  }
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const toHtml = (text: string) =>
  text
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p>${escapeHtml(paragraph)
          .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}">${url}</a>`)
          .replace(/\n/g, '<br>')}</p>`
    )
    .join('')

export interface NewsletterHeader {
  title: string
  dateSv: string
  dateEng: string
  location: string | null
  ticketUrl: string | null
  eventUrl?: string | null
}

export const composeNewsletter = (header: NewsletterHeader, blocks: Bilingual[]) => {
  const top = (isSv: boolean) =>
    [
      `${isSv ? 'Nästa show' : 'Next show'}: ${header.title}`,
      (isSv ? header.dateSv : header.dateEng) && `📅 ${isSv ? header.dateSv : header.dateEng}`,
      header.location && `📍 ${header.location}`,
      header.ticketUrl && `🎟️ ${isSv ? 'Biljetter' : 'Tickets'}: ${header.ticketUrl}`,
      header.eventUrl && `🔗 ${isSv ? 'Läs mer' : 'Read more'}: ${header.eventUrl}`,
    ]
      .filter(Boolean)
      .join('\n')

  const section = (isSv: boolean) => [
    top(isSv),
    ...blocks.map((b) => (isSv ? b.sv : b.eng)).filter(Boolean),
  ]

  const swedish = ['🇸🇪 (for English – scroll down)', ...section(true)]
  const english = ['🇬🇧 English', ...section(false)]
  return {
    text: [...swedish, ...english].join('\n\n✦\n\n'),
    html: [swedish, english]
      .map((parts) => parts.map(toHtml).join('<p style="text-align:center">✦</p>'))
      .join('<hr>'),
  }
}
