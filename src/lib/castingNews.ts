// The standard text of the three casting call emails, filled in from the event.
import type { EventMarketingData } from '@/services/eventService'
import type {
  CastingNewsContent,
  CastingNewsKind,
} from '../../netlify/edge-functions/_shared/castingNewsHtml.ts'
import {
  CASTING_PAY_SV,
  CASTING_PAY_ENG,
  CASTING_TRAVEL_SV,
  CASTING_TRAVEL_ENG,
  CASTING_MEDIA_SV,
  CASTING_MEDIA_ENG,
} from './castingTerms.ts'

export type CastingNewsEvent = Pick<
  EventMarketingData,
  | 'title'
  | 'subtitle'
  | 'location'
  | 'eventStart'
  | 'castingCallStart'
  | 'castingCallDeadline'
  | 'castingInfoSv'
  | 'castingInfoEng'
>

const formatDate = (value: string | null, locale: 'sv-SE' | 'en-GB') => {
  if (!value) return null
  // Noon, so a date-only value can't slip to the day before
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value)
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
}

// Leaves out whatever the event doesn't have yet
const lines = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join('\n')
const paragraphs = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join('\n\n')

const buildBody = (event: CastingNewsEvent, kind: CastingNewsKind, isSv: boolean): string => {
  const locale = isSv ? 'sv-SE' : 'en-GB'
  const t = (sv: string, eng: string) => (isSv ? sv : eng)
  const start = formatDate(event.castingCallStart, locale)
  const deadline = formatDate(event.castingCallDeadline, locale)
  const show = formatDate(event.eventStart, locale)
  const castingInfo = (isSv ? event.castingInfoSv : event.castingInfoEng)?.trim()
  const eventLines = lines(
    show && `📅 ${t('Eventdatum', 'Event date')}: ${show}`,
    event.location && `📍 ${event.location}`
  )

  if (kind === 'open') {
    return paragraphs(
      t(
        `Vårt casting call till ${event.title} öppnar idag!`,
        `Our casting call for ${event.title} opens today!`
      ),
      lines(
        eventLines,
        start && `🎭 ${t('Ansökan öppnar', 'Applications open')}: ${start}`,
        deadline && `⏳ ${t('Sista ansökningsdag', 'Deadline')}: ${deadline}`
      ),
      lines(t('## 💰 Ersättning', '## 💰 Pay'), t(CASTING_PAY_SV, CASTING_PAY_ENG)),
      lines(t('## 🎥 Foto & film', '## 🎥 Photo & video'), t(CASTING_MEDIA_SV, CASTING_MEDIA_ENG)),
      lines(
        t('## 🚆 Resa & boende', '## 🚆 Travel & accommodation'),
        t(CASTING_TRAVEL_SV, CASTING_TRAVEL_ENG)
      ),
      castingInfo &&
        lines(
          t('## ✨ För dig som vill söka', '## ✨ For those who want to apply'),
          t('⚠️ Spoilervarning för gäster!', '⚠️ Spoiler warning for guests!')
        ),
      castingInfo
    )
  }

  if (kind === 'reminder') {
    return paragraphs(
      t(
        `En vecka kvar att söka till ${event.title}!`,
        `One week left to apply for ${event.title}!`
      ),
      deadline && `${t('Sista ansökningsdag', 'Deadline')}: ${deadline}`,
      eventLines,
      t(
        'Vi välkomnar alla: oavsett bakgrund, ålder, kroppstyp, könsidentitet eller erfarenhet.',
        'Everyone is welcome: whatever your background, age, body type, gender identity or experience.'
      )
    )
  }

  return paragraphs(
    t(
      `Nu är vårt casting call till ${event.title} stängt. Stort tack till alla som sökt!`,
      `Our casting call for ${event.title} is now closed. Thank you so much to everyone who applied!`
    ),
    t(
      'Vi går nu igenom alla ansökningar. Har du sökt får du svar av oss via mejl.',
      "We're now going through all the applications. If you applied, you'll get an answer from us by email."
    ),
    show && t(`Hoppas vi ses den ${show}!`, `We hope to see you on ${show}!`)
  )
}

export const buildCastingNews = (
  event: CastingNewsEvent,
  kind: CastingNewsKind
): CastingNewsContent => {
  const subject = (isSv: boolean) =>
    ({
      open: isSv ? `Casting call öppet: ${event.title}` : `Casting call open: ${event.title}`,
      reminder: isSv
        ? `En vecka kvar att söka: ${event.title}`
        : `One week left to apply: ${event.title}`,
      closed: isSv ? `Casting call stängt: ${event.title}` : `Casting call closed: ${event.title}`,
    })[kind]

  return {
    subjectSv: subject(true),
    subjectEng: subject(false),
    bodySv: buildBody(event, kind, true),
    bodyEng: buildBody(event, kind, false),
  }
}
