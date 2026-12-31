import { useState } from 'react'
import {
  Calendar,
  MapPin,
  UserPlus,
  ExternalLink,
  CalendarClock,
  Image as ImageIcon,
  Info,
} from 'lucide-react'
import { formatDateTime } from '@/lib/utils'
import type { Event } from '@/types/types'
import { useLanguage } from '@/contexts/LanguageContext'
import { Link } from 'react-router-dom'
import { TicketButton } from './TicketButton'
import { EventScheduleFlipCard } from './EventScheduleFlipCard'
import { Button } from '@/components/ui/Button'

interface EventWithVenue extends Event {
  venues?: {
    id: string
    name: string
    map_link: string
  } | null
}

export const EventInfo = ({ event }: { event: EventWithVenue }) => {
  const { language, t } = useLanguage()
  const [isScheduleFlipped, setIsScheduleFlipped] = useState(false)

  if (!event) return null

  const glowColor = event.glow_color || '#D4AF37'
  const glowVars: React.CSSProperties & { [key: `--${string}`]: string } = {
    '--glow-color': glowColor,
  }

  const upcomingEvent = event.event_end ? new Date(event.event_end) > new Date() : true

  return (
    <div className="w-full space-y-10">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-16">
        {/* PROMO IMAGE — flips to the evening's schedule instead of adding a whole new
            section further down an already long page. justify-between (+ the grid's default
            stretch now that items-center is gone) pins this button to the bottom of the
            column, at the same height as the ticket/casting row in the info column opposite
            it — direct feedback 2026-09-24, the two action rows were "a little off" from each
            other under items-center, which vertically centered each column independently
            instead of anchoring both to a shared baseline. */}
        <div className="flex flex-col items-center justify-between gap-6 w-full">
          <EventScheduleFlipCard
            imageId={event.image_id}
            glowVars={glowVars}
            isFlipped={isScheduleFlipped}
          />
          <Button
            variant="outline"
            type="button"
            onClick={() => setIsScheduleFlipped((prev) => !prev)}
            className="text-xs py-2 px-4 inline-flex items-center gap-1.5"
          >
            {isScheduleFlipped ? (
              <>
                <ImageIcon className="h-3.5 w-3.5" />
                {t('Tillbaka till bild', 'Back to image')}
              </>
            ) : (
              <>
                <CalendarClock className="h-3.5 w-3.5" />
                {t('Se kvällens upplägg', 'See schedule')}
              </>
            )}
          </Button>
        </div>

        {/* INFO */}
        <div className="flex flex-col gap-6 w-full max-w-[450px] mx-auto md:mx-0 text-center md:text-left">
          {/* The card is centered on the image's own vertical center: it sits in the space above a
              bottom row that always reserves the same height as the "See schedule" button under
              the image (the ticket/casting links go there, and on past events it stays empty), so
              both columns have the same usable height. Direct feedback 2026-10-26. */}
          <div className="flex-1 flex items-center">
            <div className="info-panel w-full">
              <div className="info-field-row-divided last:border-b-0">
                <Info className="icon-accent-md" strokeWidth={1.5} />
                <div>
                  <span className="label-kicker">{t('Språk:', 'Language:')}</span>
                  <span className="text-foreground/90">
                    {event.is_english
                      ? t('Värden kommer att tala engelska', 'The host will be speaking English')
                      : t('Värden kommer att tala svenska', 'The host will be speaking Swedish')}
                  </span>
                </div>
              </div>

              <div className="info-field-row-divided last:border-b-0">
                <MapPin className="icon-accent-md" strokeWidth={1.5} />
                <div>
                  <span className="label-kicker">{t('Plats:', 'Venue:')}</span>
                  <span className="text-foreground/90">
                    {event.venues ? (
                      <a
                        href={event.venues.map_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-foreground hover:underline inline-flex items-center gap-1"
                      >
                        {event.venues.name}
                        <ExternalLink size={12} className="opacity-70" />
                      </a>
                    ) : (
                      event.location || 'TBA'
                    )}
                  </span>
                </div>
              </div>

              <div className="info-field-row-divided last:border-b-0">
                <Calendar className="icon-accent-md" strokeWidth={1.5} />
                <div>
                  <span className="label-kicker">{t('Start:', 'Starts:')}</span>
                  <span className="text-foreground/90">
                    {formatDateTime(language, event.event_start)}
                  </span>
                </div>
              </div>

              {event.event_end && (
                <div className="info-field-row-divided last:border-b-0">
                  <Calendar className="icon-accent-md" strokeWidth={1.5} />
                  <div>
                    <span className="label-kicker">{t('Slut:', 'Ends:')}</span>
                    <span className="text-foreground/80">
                      {formatDateTime(language, event.event_end)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* LINKS (the row keeps its height even when empty) */}
          <div className="min-h-9">
            {upcomingEvent &&
              (() => {
                const isCastingExpired = event.casting_call_deadline
                  ? new Date().getTime() > new Date(event.casting_call_deadline).getTime()
                  : false

                return (
                  <div className="flex flex-wrap gap-4 justify-center md:justify-start">
                    {/* BILJETTER */}
                    <TicketButton
                      ticket_release_date={event.ticket_release_date}
                      ticket_url={event.ticket_url}
                    />

                    {/* CASTING CALL */}
                    {event.has_casting_call &&
                      (!isCastingExpired ? (
                        <Link
                          to="/casting-call"
                          className="btn-red shadow-lg transition-all duration-300"
                        >
                          <UserPlus className="w-4 h-4 text-red-400" />
                          {t('Casting Call', 'Casting Call')}
                        </Link>
                      ) : (
                        <span className="btn-red opacity-25 cursor-not-allowed">
                          <UserPlus className="w-4 h-4 text-red-400/50 opacity-50" />
                          {t('Casting Stängd', 'Casting Closed')}
                        </span>
                      ))}
                  </div>
                )
              })()}
          </div>
        </div>
      </div>

      {/* DRESSCODE */}
      <div className="pt-4">
        <div className="gold-divider" />
      </div>
      <div className="callout-panel">
        <p className="text-info">
          {t(
            'Osäker på vad du ska ha på dig? Kolla in vår ',
            "Don't know what to wear? Check out our "
          )}
          <Link to="/dresscode" className="gold-link">
            {t('klädkod', 'dresscode')}
          </Link>
          {event.pinterest_link && (
            <>
              {t(' eller denna ', ' or this ')}
              <a
                href={event.pinterest_link}
                target="_blank"
                rel="noopener noreferrer"
                className="gold-link"
              >
                {t('Pinterest-anslagstavla', 'Pinterest board')}
                <ExternalLink size={13} className="opacity-80 inline-block ml-1" />
              </a>
              {t(' för inspiration', ' for inspiration')}
            </>
          )}
          !
        </p>

        <p className="text-info">
          {t(
            'Du är alltid välkommen att kontakta oss via e-post eller sociala medier om du har frågor eller funderingar!',
            "You're always welcome to contact us via email or social media if you have questions or doubts!"
          )}
        </p>
      </div>
    </div>
  )
}
