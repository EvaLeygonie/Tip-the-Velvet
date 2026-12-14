import { useState, useEffect } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import type { Event } from '@/types/types'
import { getEventWithCasting } from '@/services/applicationService'
import { ApplicationCard } from '@/components/applications/CastingForm'
import { Seo } from '@/components/Seo'
import { CastingNewsSignup } from '@/components/applications/CastingNewsSignup'

export const CastingCall = () => {
  const { t } = useLanguage()
  const [loading, setLoading] = useState(false)
  const [castingEvents, setCastingEvents] = useState<Event[]>([])

  useEffect(() => {
    const getCastings = async () => {
      setLoading(true)
      try {
        const data = await getEventWithCasting()
        setCastingEvents(data)
      } catch (err) {
        console.error('Error fetching events:', err)
      } finally {
        setLoading(false)
      }
    }
    getCastings()
  }, [])

  if (loading)
    return (
      <div className="loading-container">
        <p className="loading-text">{t('Laddar...', 'Loading...')}</p>
      </div>
    )

  return (
    <>
      <Seo
        path="/casting-call"
        title={t(
          'Casting Call – ansök som artist | Tip the Velvet',
          'Casting Call – Apply to Perform | Tip the Velvet'
        )}
        description={t(
          'Är du burlesque-artist? Ansök till vår nästa show i Göteborg via Tip the Velvets casting call.',
          'Are you a burlesque performer? Apply to our next show in Gothenburg through the Tip the Velvet casting call.'
        )}
      />
      <div className="page-shell">
        <header className="header !mb-0 !pb-5">
          <h1>Casting Call</h1>

          <div className="gold-divider" />

          <p className="subtitle">
            {t(
              'Vill du stå på vår scen? Ansök här! Har du frågor eller funderingar är du alltid välkommen att maila oss på: ',
              'Want to join us on stage? Send us your application! If you have any questions, feel free to email us at: '
            )}
            <a href="mailto:velvet.gbg@gmail.com" className="text-accent hover:text-accent/80 ">
              <span>velvet.gbg@gmail.com</span>
            </a>
          </p>
        </header>

        <div className="mx-auto px-4 relative">
          <div className="middle-glow" />
          {castingEvents.length === 0 ? (
            <div className="text-center">
              <div className="panel-callout">
                <h2 className="text-2xl sm:text-3xl font-decorative text-accent mb-4 drop-shadow-[0_0_15px_currentColor]">
                  {t('Inga öppna casting calls', 'No Open Casting Calls')}
                </h2>
                <p className="text-foreground/80 font-sans text-lg leading-relaxed">
                  {t(
                    'Det finns inga event att söka till just nu.',
                    'There are no events to apply to at this time.'
                  )}
                </p>
                <p className="text-foreground/80 font-sans text-lg leading-relaxed">
                  {t(
                    'Följ oss på sociala medier för att hålla dig uppdaterad!',
                    'Follow us on social media to stay updated!'
                  )}
                </p>
                <CastingNewsSignup />
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto space-y-8 md:space-y-10">
              {castingEvents.map((event: Event) => (
                <ApplicationCard key={event.id} event={event} />
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
