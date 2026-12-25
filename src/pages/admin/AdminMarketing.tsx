import { useRememberedTab } from '@/hooks/useRememberedTab'
import { useState, useEffect } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { useCurrentEvent } from '@/contexts/CurrentEventContext'
import { EventPicker } from '@/components/admin/EventPicker'
import {
  getEventPerformersForAdmin,
  getEventMarketingData,
  getEventSponsorsForAdmin,
  type AdminEventPerformerRow,
  type AdminEventSponsorRow,
  type EventMarketingData,
} from '@/services/eventService'
import {
  getMarketingPosts,
  setMarketingPostStatus,
  setMarketingPostDate,
  getCustomPosts,
  type FixedMarketingPostType,
  type FixedMarketingPost,
  type CustomMarketingPost,
} from '@/services/marketingService'
import {
  POST_SCHEDULE,
  computeScheduledDate,
  toLocalIsoDate,
  type PostScheduleItem,
} from '@/lib/marketingSchedule'
import { CastingEmails } from '@/components/admin/marketing/CastingEmails'
import { EventAssetPanel } from '@/components/admin/marketing/EventAssetPanel'
import { ArtistOverviewCard } from '@/components/admin/marketing/ArtistOverviewCard'
import { EntertainerOverviewCard } from '@/components/admin/marketing/EntertainerOverviewCard'
import { getEventEntertainers, type EventEntertainer } from '@/services/entertainerService'
import { StandardPostRow } from '@/components/admin/marketing/StandardPostRow'
import { buildPostText, sortArtistsForReveal } from '@/components/admin/marketing/postText'
import { HolidayPosts } from '@/components/admin/marketing/HolidayPosts'
import { NewsletterBuilder } from '@/components/admin/marketing/NewsletterBuilder'
import { CustomPostForm } from '@/components/admin/marketing/CustomPostForm'
import { CustomPostRow } from '@/components/admin/marketing/CustomPostRow'

const EMPTY_FIXED_POST: FixedMarketingPost = { isPosted: false, content: null, postDate: null }

const DEFAULT_POST_RECORDS = Object.fromEntries(
  POST_SCHEDULE.map((item) => [item.type, EMPTY_FIXED_POST])
) as Record<FixedMarketingPostType, FixedMarketingPost>

export const AdminMarketing = () => {
  const { t, language } = useLanguage()
  const { selectedEventId } = useCurrentEvent()
  const [performers, setPerformers] = useState<AdminEventPerformerRow[]>([])
  const [sponsorRows, setSponsorRows] = useState<AdminEventSponsorRow[]>([])
  const [entertainers, setEntertainers] = useState<EventEntertainer[]>([])
  const [ticketUrl, setTicketUrl] = useState<string | null>(null)
  const [hashtags, setHashtags] = useState<string | null>(null)
  const [eventData, setEventData] = useState<EventMarketingData | null>(null)
  const [postRecords, setPostRecords] =
    useState<Record<FixedMarketingPostType, FixedMarketingPost>>(DEFAULT_POST_RECORDS)
  const [customPosts, setCustomPosts] = useState<CustomMarketingPost[]>([])
  const [showCustomPostForm, setShowCustomPostForm] = useState(false)
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useRememberedTab(
    'marketing',
    ['posts', 'emails'] as const,
    'posts'
  )

  useEffect(() => {
    if (!selectedEventId) return

    const load = async () => {
      setLoading(true)
      try {
        const [performersData, sponsors, marketingData, records, customs, entertainerRows] =
          await Promise.all([
            getEventPerformersForAdmin(selectedEventId),
            getEventSponsorsForAdmin(selectedEventId),
            getEventMarketingData(selectedEventId),
            getMarketingPosts(selectedEventId),
            getCustomPosts(selectedEventId),
            getEventEntertainers(selectedEventId),
          ])
        setPerformers(performersData.performers)
        setSponsorRows(sponsors)
        setTicketUrl(performersData.ticketUrl)
        setHashtags(performersData.hashtags)
        setEventData(marketingData)
        setPostRecords(records)
        setCustomPosts(customs)
        setEntertainers(entertainerRows)
      } catch (err) {
        console.error('Kunde inte hämta marknadsföringsdata:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [selectedEventId])

  const handleChanged = (performerId: string, patch: Partial<AdminEventPerformerRow>) => {
    setPerformers((prev) =>
      prev.map((row) => (row.performer_id === performerId ? { ...row, ...patch } : row))
    )
  }

  const handleEntertainerChanged = (id: string, patch: Partial<EventEntertainer>) => {
    setEntertainers((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  const handleTogglePost = async (postType: FixedMarketingPostType, isPosted: boolean) => {
    setPostRecords((prev) => ({ ...prev, [postType]: { ...prev[postType], isPosted } }))
    try {
      await setMarketingPostStatus(selectedEventId, postType, isPosted)
    } catch (err) {
      console.error('Kunde inte spara status:', err)
      setPostRecords((prev) => ({
        ...prev,
        [postType]: { ...prev[postType], isPosted: !isPosted },
      }))
      toast.error(t('Kunde inte spara.', 'Could not save.'))
    }
  }

  const handlePostContentSaved = (postType: FixedMarketingPostType, content: string) => {
    setPostRecords((prev) => ({ ...prev, [postType]: { ...prev[postType], content } }))
  }

  const handlePostDateChanged = async (
    postType: FixedMarketingPostType,
    postDate: string | null
  ) => {
    const previous = postRecords[postType].postDate
    setPostRecords((prev) => ({ ...prev, [postType]: { ...prev[postType], postDate } }))
    try {
      await setMarketingPostDate(selectedEventId, postType, postDate)
    } catch (err) {
      console.error('Kunde inte spara datum:', err)
      setPostRecords((prev) => ({ ...prev, [postType]: { ...prev[postType], postDate: previous } }))
      toast.error(t('Kunde inte spara datum.', 'Could not save date.'))
    }
  }

  const handleHashtagsSaved = (newHashtags: string) => {
    setHashtags(newHashtags)
    setEventData((prev) => (prev ? { ...prev, hashtags: newHashtags } : prev))
  }

  // One schedule item's row — pulled out of the old single `.map()` so both columns of the
  // split layout below can render individual rows by type (artists_soon/
  // artists_all_together move into the Artists column) without duplicating this lookup
  // logic. Direct feedback 2026-09-22.
  // The date a row is shown under: the board's own override if set, else the suggested one.
  const effectiveDateIso = (item: PostScheduleItem): string | null => {
    const saved = postRecords[item.type].postDate
    if (saved) return saved
    const date = eventData ? computeScheduledDate(item, eventData) : null
    return date ? toLocalIsoDate(date) : null
  }

  // Schedule order, re-sorted by effective date so changing a row's date moves it in the list.
  // Array.sort is stable, so equal/missing dates keep their schedule order.
  const sortByEffectiveDate = (items: PostScheduleItem[]) =>
    [...items].sort((a, b) => {
      const dateA = effectiveDateIso(a)
      const dateB = effectiveDateIso(b)
      return dateA && dateB ? dateA.localeCompare(dateB) : 0
    })

  const renderPostRow = (item: PostScheduleItem) => {
    const suggestedDate = eventData ? computeScheduledDate(item, eventData) : null
    const generateText = eventData
      ? () => buildPostText(item.type, { event: eventData, performers, sponsorRows, entertainers })
      : null
    const record = postRecords[item.type]

    return (
      <StandardPostRow
        key={`${selectedEventId}-${item.type}`}
        eventId={selectedEventId}
        postType={item.type}
        label={language === 'sv' ? item.labelSv : item.labelEng}
        suggestedDateIso={suggestedDate ? toLocalIsoDate(suggestedDate) : null}
        savedPostDate={record.postDate}
        isPosted={record.isPosted}
        savedContent={record.content}
        generateText={generateText}
        onToggle={(checked) => handleTogglePost(item.type, checked)}
        onSaved={(content) => handlePostContentSaved(item.type, content)}
        onDateChanged={(postDate) => handlePostDateChanged(item.type, postDate)}
      />
    )
  }

  const renderArtistsSection = () => (
    <div key="artists-section" className="space-y-2 pt-2">
      {performers.length === 0 ? (
        <div className="callout-panel italic text-center text-foreground/40 bg-black/10 border-dashed border-accent/10 py-8">
          {t(
            'Inga bekräftade artister för detta event ännu.',
            'No confirmed artists for this event yet.'
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {sortArtistsForReveal(performers).map((row) => (
            <ArtistOverviewCard
              key={row.performer_id}
              row={row}
              event={{
                id: selectedEventId,
                title: eventData?.title ?? '',
                ticketUrl,
                hashtags,
                slug: eventData?.slug ?? null,
                eventStart: eventData?.eventStart ?? null,
                location: eventData?.location ?? null,
              }}
              onChanged={handleChanged}
            />
          ))}
        </div>
      )}
    </div>
  )

  return (
    <div className="page-shell">
      <div className="bg-glow-spot" />
      <h1>{t('Marknadsföring', 'Marketing')}</h1>
      <div className="gold-divider" />

      <EventPicker />

      <div className="flex flex-wrap justify-center gap-2 mt-6">
        {(
          [
            ['posts', t('Inlägg', 'Posts')],
            ['emails', t('Mailmallar', 'Email templates')],
          ] as const
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={
              activeTab === tab
                ? 'btn-gold text-xs py-2 px-4'
                : 'btn-gold-outline text-xs py-2 px-4'
            }
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'emails' && (
        <div className="max-w-5xl mx-auto mt-8 space-y-8">
          {selectedEventId && <CastingEmails />}
          {eventData && !loading && (
            <NewsletterBuilder
              key={selectedEventId}
              sources={{ event: eventData, performers, sponsorRows, entertainers }}
              postRecords={postRecords}
            />
          )}
        </div>
      )}

      {activeTab === 'posts' && selectedEventId && !loading && (
        <div className="max-w-5xl mx-auto mt-8 space-y-8">
          {eventData && (
            <EventAssetPanel
              event={eventData}
              performers={performers}
              sponsorRows={sponsorRows}
              onHashtagsSaved={handleHashtagsSaved}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Everything artist-related (the two reveal posts either side of the artist
                overview cards) plus the follow-up custom/seasonal posts get their own column,
                separate from the chronological standard-post checklist — direct feedback
                2026-09-22. */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-decorative text-lg text-foreground/90">
                  {t('Standardinlägg', 'Standard posts')}
                </h3>
                <span className="text-[11px] text-foreground/50">
                  {t('Postat på sociala medier', 'Posted on social media')}
                </span>
              </div>
              <div className="space-y-2">
                {sortByEffectiveDate(
                  POST_SCHEDULE.filter(
                    (item) => item.type !== 'artists_soon' && item.type !== 'artists_all_together'
                  )
                ).map(renderPostRow)}
              </div>
            </div>

            <div className="space-y-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-decorative text-lg text-foreground/90">
                    {t('Artister', 'Artists')}
                  </h3>
                  <span className="text-[11px] text-foreground/50">
                    {t('Postat på sociala medier', 'Posted on social media')}
                  </span>
                </div>
                <div className="space-y-2">
                  {renderPostRow(POST_SCHEDULE.find((i) => i.type === 'artists_soon')!)}
                  {renderArtistsSection()}
                  {renderPostRow(POST_SCHEDULE.find((i) => i.type === 'artists_all_together')!)}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-decorative text-lg text-foreground/90">
                    {t('Förshowunderhållning', 'Pre-show entertainment')}
                  </h3>
                  <span className="text-[11px] text-foreground/50">
                    {t('Postat på sociala medier', 'Posted on social media')}
                  </span>
                </div>
                {entertainers.length === 0 ? (
                  <div className="callout-panel italic text-center text-foreground/40 bg-black/10 border-dashed border-accent/10 py-6">
                    {t(
                      'Ingen förshowunderhållning tilldelad än. Lägg till under Eventplan → Bemanning → Underhållning.',
                      'No pre-show entertainment assigned yet. Add them under Event Plan → Staffing → Entertainment.'
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {entertainers.map((row) => (
                      <EntertainerOverviewCard
                        key={row.id}
                        row={row}
                        event={{
                          id: selectedEventId,
                          ticketUrl,
                          hashtags,
                          slug: eventData?.slug ?? null,
                          eventStart: eventData?.eventStart ?? null,
                          location: eventData?.location ?? null,
                        }}
                        onChanged={handleEntertainerChanged}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-decorative text-lg text-foreground/90">
                    {t('Egna inlägg', 'Custom posts')}
                  </h3>
                  {!showCustomPostForm && (
                    <button
                      type="button"
                      onClick={() => setShowCustomPostForm(true)}
                      className="flex items-center gap-1.5 text-[11px] py-1.5 px-3 border border-accent/20 rounded text-accent hover:bg-accent hover:text-black transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t('Lägg till', 'Add')}
                    </button>
                  )}
                </div>

                {showCustomPostForm && eventData && (
                  <CustomPostForm
                    event={eventData}
                    onCreated={(post) => {
                      setCustomPosts((prev) => [...prev, post])
                      setShowCustomPostForm(false)
                    }}
                    onCancel={() => setShowCustomPostForm(false)}
                  />
                )}

                {customPosts.length === 0 && !showCustomPostForm ? (
                  <div className="callout-panel italic text-center text-foreground/40 bg-black/10 border-dashed border-accent/10 py-6">
                    {t('Inga egna inlägg tillagda ännu.', 'No custom posts added yet.')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {customPosts.map((post) => (
                      <CustomPostRow
                        key={post.id}
                        post={post}
                        onChanged={(updated) =>
                          setCustomPosts((prev) =>
                            prev.map((p) => (p.id === updated.id ? updated : p))
                          )
                        }
                        onDeleted={(id) =>
                          setCustomPosts((prev) => prev.filter((p) => p.id !== id))
                        }
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-decorative text-lg text-foreground/90">
                    {t('Högtider', 'Holidays')}
                  </h3>
                  <span className="text-[11px] text-foreground/50">
                    {t('Postat på sociala medier', 'Posted on social media')}
                  </span>
                </div>
                <HolidayPosts />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'posts' && selectedEventId && loading && (
        <div className="loading-container">
          <div className="loading-text">{t('Öppnar ridån...', 'Opening the curtain...')}</div>
        </div>
      )}
    </div>
  )
}
