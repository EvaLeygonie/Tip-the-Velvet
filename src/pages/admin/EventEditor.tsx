import { todayIso } from '@/lib/castingStatus'
import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Eye, Users } from 'lucide-react'
import { toast } from 'sonner'
import useEyeDropper from 'use-eye-dropper'
import { useLanguage } from '@/contexts/LanguageContext'
import { useCurrentEvent } from '@/contexts/CurrentEventContext'
import { DateTimeFields } from '@/components/admin/DateTimeFields'
import { FloatingBackLink } from '@/components/FloatingBackLink'
import type { Event, CreateEventInput } from '@/types/types'
import {
  createSlug,
  getImageSrc,
  utcToLocal,
  localToUtc,
  DEFAULT_EVENT_HASHTAGS,
} from '@/lib/utils'
import { getAdminEventDetails, getAllVenues } from '@/services/eventService'
import { deleteRow } from '@/services/databaseService'
import { uploadToCloudinary, deleteFromCloudinary } from '@/services/cloudinaryService'
import { ImageCategory } from '@/types/media'
import { useConfirm } from '@/contexts/ConfirmContext'
import { syncCastingMailTodos, syncEventReminderTodos } from '@/services/todoService'

interface DropdownOption {
  id: string
  name: string
}

export const EventEditor = () => {
  const { t, language } = useLanguage()
  const { refreshEvents } = useCurrentEvent()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const { slug } = useParams()
  const { open, isSupported } = useEyeDropper()

  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [tempFile, setTempFile] = useState<File | null>(null)
  const [oldImageId, setOldImageId] = useState<string | null>(null)

  const [venues, setVenues] = useState<DropdownOption[]>([])

  const [formData, setFormData] = useState<Partial<Event>>({
    title: '',
    slug: '',
    status: 'draft',
    has_casting_call: false,
    glow_color: '#D4AF37',
    venue_id: null,
    location: '',
    hashtags: DEFAULT_EVENT_HASHTAGS,
  })

  const glowColor = formData.glow_color || '#D4AF37'
  const glowVars: React.CSSProperties & { [key: `--${string}`]: string } = {
    '--glow-color': glowColor,
  }
  const colorBoxVars: React.CSSProperties = {
    backgroundColor: glowColor,
    boxShadow: formData.glow_color ? `0 0 15px ${glowColor}` : 'none',
  }

  const [loadedStatus, setLoadedStatus] = useState<string | null>(null)

  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      try {
        const venuesData = await getAllVenues()
        setVenues((venuesData || []).filter((v) => v.id && v.name) as DropdownOption[])

        if (slug) {
          const data = await getAdminEventDetails(slug)
          if (data) {
            setFormData({
              ...data,
              event_start: data.event_start ? utcToLocal(data.event_start) : null,
              event_end: data.event_end ? utcToLocal(data.event_end) : null,
            })
            setOldImageId(data.image_id)
            setLoadedStatus(data.status)
          }
        }
      } catch (err) {
        toast.error(t('Kunde inte ladda data', 'Failed to load data'))
        console.error(err)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [slug, t])

  const handlePickColor = useCallback(() => {
    const openPicker = async () => {
      try {
        const color = await open()
        setFormData((prev) => ({ ...prev, glow_color: color.sRGBHex }))
      } catch (e) {
        console.log(e)
      }
    }
    openPicker()
  }, [open])

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const previewUrl = URL.createObjectURL(file)

    setTempFile(file)
    setFormData((prev) => ({ ...prev, image_id: previewUrl }))
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  // Start/end are 'YYYY-MM-DDTHH:mm' strings, edited as a separate date and time. Choosing a
  // start date defaults the time to 19:00 and the end to 02:00 the next day; the end follows
  // the start date only while it still has that default, so a manually set end is never touched.
  const DEFAULT_START_TIME = '19:00'
  const DEFAULT_END_TIME = '02:00'
  const nextDay = (date: string) => {
    const d = new Date(`${date}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 1)
    return d.toISOString().slice(0, 10)
  }

  const handleStartDateChange = (date: string) => {
    setFormData((prev) => {
      if (!date) return { ...prev, event_start: null }
      const time = prev.event_start?.slice(11, 16) || DEFAULT_START_TIME
      const prevDate = prev.event_start?.slice(0, 10)
      const endIsDefault =
        !prev.event_end ||
        (prevDate && prev.event_end === `${nextDay(prevDate)}T${DEFAULT_END_TIME}`)
      return {
        ...prev,
        event_start: `${date}T${time}`,
        event_end: endIsDefault ? `${nextDay(date)}T${DEFAULT_END_TIME}` : prev.event_end,
      }
    })
  }

  const handleStartTimeChange = (time: string) =>
    setFormData((prev) =>
      prev.event_start
        ? { ...prev, event_start: `${prev.event_start.slice(0, 10)}T${time || DEFAULT_START_TIME}` }
        : prev
    )

  const handleEndDateChange = (date: string) =>
    setFormData((prev) => ({
      ...prev,
      event_end: date ? `${date}T${prev.event_end?.slice(11, 16) || DEFAULT_END_TIME}` : null,
    }))

  const handleEndTimeChange = (time: string) =>
    setFormData((prev) =>
      prev.event_end
        ? { ...prev, event_end: `${prev.event_end.slice(0, 10)}T${time || DEFAULT_END_TIME}` }
        : prev
    )

  const handleVenueChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedId = e.target.value || null
    const selectedVenue = venues.find((v) => v.id === selectedId)

    setFormData((prev) => ({
      ...prev,
      venue_id: selectedId,
      location: selectedVenue ? selectedVenue.name : '',
    }))
  }

  const handleSave = async () => {
    if (!formData.title) return toast.error(t('Titel krävs', 'Title is required'))

    setLoading(true)
    const finalSlug = formData.slug || createSlug(formData.title)
    let finalImageId = formData.image_id

    if (tempFile) {
      setUploading(true)

      try {
        if (oldImageId) {
          try {
            await deleteFromCloudinary(oldImageId)
          } catch (err) {
            console.error('Kunde inte radera den gammal bild:', err)
            toast.error(t('Kunde inte radera den gamla bilden', 'Failed to delete the old image'))
          }
        }

        const context = {
          event: formData.title,
          category: ImageCategory.EVENT_PROMO,
        }

        finalImageId = await uploadToCloudinary(
          tempFile,
          'Promo',
          [finalSlug, ImageCategory.EVENT_PROMO],
          finalSlug,
          context
        )
        setOldImageId(finalImageId)
        setTempFile(null)
      } catch (err) {
        setLoading(false)
        setUploading(false)
        toast.error(t('Kunde inte ladda upp bilden', 'Cloudinary upload failed'))
        console.error(err)
        return
      } finally {
        setUploading(false)
      }
    }

    const payload: CreateEventInput = {
      title: formData.title || '',
      subtitle: formData.subtitle || null,
      slug: finalSlug,
      status: formData.status || 'draft',
      // Casting dates are what switch a casting call on (there is no separate switch). It is off
      // once the deadline has passed or the event is archived/cancelled, so saving an old event
      // never reopens it; the nightly job keeps handling the same days.
      has_casting_call: (() => {
        const status = formData.status || 'draft'
        if (status === 'archived' || status === 'cancelled') return false
        const deadline = formData.casting_call_deadline
        if (deadline && deadline < todayIso()) return false
        return Boolean(formData.casting_call_start || formData.casting_call_deadline)
      })(),

      casting_call_start: formData.casting_call_start || null,
      casting_call_deadline: formData.casting_call_deadline || null,
      // Publishing opens the "I'm interested" box on the Join Us form (the nightly job does the
      // same for events it publishes, and closes it on the event day).
      staff_recruitment_open:
        formData.status === 'published' && loadedStatus !== 'published'
          ? true
          : formData.staff_recruitment_open || false,
      casting_info_sv: formData.casting_info_sv || null,
      casting_info_eng: formData.casting_info_eng || null,
      description_sv: formData.description_sv || null,
      description_eng: formData.description_eng || null,
      glow_color: formData.glow_color || '#D4AF37',
      image_id: finalImageId || null,
      event_start: formData.event_start ? localToUtc(formData.event_start) : null,
      event_end: formData.event_end ? localToUtc(formData.event_end) : null,
      reveal_date: formData.reveal_date || null,
      venue_id: formData.venue_id || null,
      location: formData.location || null,
      ticket_url: formData.ticket_url || null,
      afterparty_playlist: formData.afterparty_playlist || null,
      ticket_release_date: formData.ticket_release_date || null,
      tickets_price: formData.tickets_price || null,
      pinterest_link: formData.pinterest_link || null,
      facebook_event: formData.facebook_event || null,
      fb_album_url: formData.fb_album_url || null,
      photobooth_url: formData.photobooth_url || null,
      checkin_url: formData.checkin_url || null,
      hashtags: formData.hashtags || null,
    }

    try {
      const { data: saved, error } = slug
        ? await supabase.from('events').update(payload).eq('slug', slug).select('id').single()
        : await supabase.from('events').insert([payload]).select('id').single()

      if (error) throw error

      if (payload.has_casting_call) {
        try {
          const created = await syncCastingMailTodos(
            saved.id,
            { start: payload.casting_call_start, deadline: payload.casting_call_deadline },
            {
              open: t(
                'Mejla casting-listan: casting call öppnar',
                'Email the casting list: casting opens'
              ),
              reminder: t(
                'Mejla casting-listan: en vecka kvar',
                'Email the casting list: one week left'
              ),
              closed: t(
                'Mejla casting-listan: casting call stängd',
                'Email the casting list: casting closed'
              ),
              details: t(
                'Skicka från Mailchimp till taggen "Casting": https://www.tipthevelvet.nu/casting-call',
                'Send from Mailchimp to the tag "Casting": https://www.tipthevelvet.nu/casting-call'
              ),
            }
          )
          if (created > 0) {
            toast.info(
              t(
                'Påminnelser om att mejla casting-listan tillagda på översikten.',
                'Reminders to email the casting list added to the dashboard.'
              )
            )
          }
        } catch (err) {
          console.error(err)
          toast.error(
            t(
              'Kunde inte skapa påminnelserna. Glöm inte att mejla casting-listan!',
              'Could not create the reminders. Remember to email the casting list!'
            )
          )
        }
      }

      try {
        await syncEventReminderTodos(saved.id, payload, language === 'sv')
      } catch (err) {
        console.error(err)
        toast.error(t('Kunde inte skapa påminnelserna.', 'Could not create the reminders.'))
      }

      toast.success(slug ? t('Uppdaterat!', 'Updated!') : t('Skapat!', 'Created!'))
      await refreshEvents()

      if (!slug) navigate(`/admin/event-editor/${finalSlug}`)
    } catch (err) {
      toast.error(t('Kunde inte spara eventet', 'Failed to save event'))
      console.log(err)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    const confirmed = await confirm({
      message: t(
        'Är du säker på att du vill radera detta event?',
        'Are you sure you want to delete this event?'
      ),
      destructive: true,
    })
    if (!confirmed) return
    setLoading(true)

    try {
      if (oldImageId) {
        try {
          await deleteFromCloudinary(oldImageId)
        } catch (cloudinaryErr) {
          console.error('Cloudinary delete failed:', cloudinaryErr)
          toast.error(
            t('Kunde inte radera bilden från Cloudinary', 'Failed to delete image from Cloudinary')
          )
        }
      }

      await deleteRow('events', formData.id || '')

      toast.success(t('Event raderat!', 'Event deleted!'))
      await refreshEvents()
      navigate('/events')
    } catch (err) {
      toast.error(t('Kunde inte radera eventet', 'Failed to delete event'))
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const isReadyToUpload = formData.title && formData.title.trim().length > 2
  const liveSlug = formData.slug || createSlug(formData.title || '')

  return (
    <div className="page-shell" style={{ '--glow-color': glowColor } as React.CSSProperties}>
      <div className="bg-glow-spot bg-glow-spot-tinted" />
      <div className="editor-container editor-tight">
        <FloatingBackLink
          to={slug ? `/events/event/${slug}` : '/events'}
          label={t('Tillbaka', 'Back')}
        />
        <div className="section-header-triad">
          <div className="header-side-content md:justify-start" />
          <h1>{slug ? t('Redigera Event', 'Edit Event') : t('Skapa Event', 'Create Event')}</h1>
          <div className="hidden md:block"></div>
        </div>
        <div className="gold-divider" />

        <header className="flex flex-col lg:flex-row justify-between items-stretch gap-8 text-left">
          <div className="flex-1 flex flex-col justify-between gap-6">
            {/* TITLE & SUBTITLE */}
            <div className="space-y-2">
              <label className="form-label-gold">{t('Event Titel', 'Event Title')}</label>
              <input
                type="text"
                name="title"
                value={formData.title || ''}
                onChange={handleChange}
                placeholder="Ex: Once Upon a Time..."
                className="input-ghost-title"
              />
              <label className="form-label-gold">{t('Event Undertitel', 'Event Subtitle')}</label>
              <input
                type="text"
                name="subtitle"
                value={formData.subtitle || ''}
                onChange={handleChange}
                placeholder="Ex: A Fairytale Ball..."
                className="input-ghost-subtitle"
              />
            </div>

            {/* REVEAL & CASTING CALL */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-4 sm:gap-x-6 items-stretch sm:items-center bg-black/50 border border-accent/10 rounded-xl px-4 sm:px-6 py-3 mt-6 sm:mt-auto">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 w-full sm:w-auto min-w-0">
                <div className="flex items-center gap-3">
                  <Eye className="w-5 h-5 text-accent shrink-0" />
                  <label className="form-label-gold whitespace-nowrap">
                    {t('Publiceras:', 'Reveal Date:')}
                  </label>
                </div>
                <input
                  type="date"
                  name="reveal_date"
                  value={formData.reveal_date || ''}
                  onChange={handleChange}
                  className="editor-input bg-black/20 border border-white/5 rounded px-2 py-1 text-sm text-foreground/90 w-full sm:!w-40 min-w-0 focus:border-accent/40 outline-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 w-full sm:w-auto min-w-0">
                <div className="flex items-center gap-3">
                  <Users className="w-5 h-5 text-accent shrink-0" />
                  <label className="form-label-gold whitespace-nowrap">
                    {t('Casting Call:', 'Casting Call:')}
                  </label>
                </div>
                <div className="flex flex-wrap gap-2 sm:gap-3">
                  <input
                    type="date"
                    name="casting_call_start"
                    value={formData.casting_call_start || ''}
                    onChange={handleChange}
                    className="editor-input bg-black/20 border border-white/5 rounded px-2 py-1 text-sm text-foreground/90 !w-auto flex-1 min-w-[8.5rem] sm:flex-none sm:!w-40 focus:border-accent/40 outline-none"
                  />
                  <input
                    type="date"
                    name="casting_call_deadline"
                    value={formData.casting_call_deadline || ''}
                    onChange={handleChange}
                    className="editor-input bg-black/20 border border-white/5 rounded px-2 py-1 text-sm text-foreground/90 !w-auto flex-1 min-w-[8.5rem] sm:flex-none sm:!w-40 focus:border-accent/40 outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: PRACTICAL INFO */}
          <div className="admin-control-panel w-full lg:w-80 shrink-0">
            <div className="panel-row">
              <label className="form-label-gold">Status:</label>
              <select
                name="status"
                value={formData.status || 'draft'}
                onChange={handleChange}
                className="admin-select h-11 sm:h-auto !w-auto !py-1"
              >
                <option value="draft">{t('Utkast', 'Draft')}</option>
                <option value="published">{t('Publicerat', 'Published')}</option>
                <option value="archived">{t('Arkiverat', 'Archived')}</option>
                <option value="cancelled">{t('Avbokat', 'Cancelled')}</option>
              </select>
            </div>

            <div className="panel-row">
              <label className="form-label-gold">URL:</label>
              <div className="flex items-center gap-1 h-11 sm:h-auto bg-black/40 px-3 py-1 rounded border border-accent/20 sm:border-accent/10 sm:flex-1">
                <span className="text-[10px] opacity-40 font-mono">/</span>
                <input
                  name="slug"
                  value={liveSlug}
                  onChange={(e) => setFormData({ ...formData, slug: createSlug(e.target.value) })}
                  placeholder="url-slug"
                  className="input-slug-inline text-right flex-1"
                />
              </div>
            </div>

            {/* TIME & PLACE */}
            <div className="panel-row">
              <label className="form-label-gold">{t('Startar:', 'Starts:')}</label>
              <DateTimeFields
                value={formData.event_start}
                onDateChange={handleStartDateChange}
                onTimeChange={handleStartTimeChange}
              />
            </div>
            <div className="panel-row">
              <label className="form-label-gold">{t('Slutar:', 'Ends:')}</label>
              <DateTimeFields
                value={formData.event_end}
                onDateChange={handleEndDateChange}
                onTimeChange={handleEndTimeChange}
              />
            </div>
            {/* PLATS (DROPDOWN) */}
            <div className="panel-row">
              <label className="form-label-gold">{t('Plats:', 'Location:')}</label>
              <select
                name="venue_id"
                value={formData.venue_id || ''}
                onChange={handleVenueChange}
                className="admin-select h-11 sm:h-auto !w-auto !py-1"
              >
                <option value="">-- {t('Välj plats...', 'Select location...')} --</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        {/* CASTING INFO */}
        <div className="form-row-2">
          <div className="form-field">
            <label className="form-label-gold">Casting info (SV)</label>
            <textarea
              name="casting_info_sv"
              value={formData.casting_info_sv || ''}
              onChange={handleChange}
              className="editor-textarea min-h-[150px]"
              placeholder="Estetiskt tema, showtema, sårbarhet..."
            />
          </div>

          <div className="form-field">
            <label className="form-label-gold">Casting info (ENG)</label>
            <textarea
              name="casting_info_eng"
              value={formData.casting_info_eng || ''}
              onChange={handleChange}
              className="editor-textarea min-h-[150px]"
              placeholder="Aesthetic theme, show theme..."
            />
          </div>
        </div>

        <div className="gold-divider" />

        {/* PROMO IMAGE */}
        <div className="content-grid">
          <div className="space-y-4">
            <label className="form-label-gold">{t('Promobild:', 'Promo Image:')}</label>
            <div className="promo-upload-square">
              {formData.image_id ? (
                <div className="absolute inset-0 group">
                  <img
                    src={getImageSrc(formData.image_id)}
                    className="promo-image border-2 glow-border"
                    style={glowVars}
                    alt="Preview"
                  />

                  <div className="promo-image-change">
                    <label htmlFor="image-up" className="btn-admin cursor-pointer">
                      {t('Byt bild', 'Change Image')}
                    </label>
                  </div>
                </div>
              ) : (
                <label htmlFor="image-up" className="btn-admin">
                  {uploading ? t('Laddar...', 'Uploading...') : t('Välj Bild', 'Select Image')}
                </label>
              )}
              <input type="file" id="image-up" className="hidden" onChange={handleImageUpload} />
            </div>
            <div className="admin-card-bg p-4 space-y-3">
              <label className="form-label-gold block">
                {t('Glow Färg (Hex)', 'Glow Color (Hex)')}
              </label>

              <div className="flex flex-wrap items-center gap-3">
                {isSupported() ? (
                  <button
                    type="button"
                    onClick={handlePickColor}
                    className="p-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-md transition-all group"
                    title={t('Hämta färg från bild', 'Pick color from image')}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-accent group-hover:scale-110 transition-transform"
                    >
                      <path d="m2 22 1-1h3l9-9" />
                      <path d="M3 21v-3l9-9" />
                      <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l-3-3Z" />
                    </svg>
                  </button>
                ) : (
                  <span className="order-last w-full text-[11px]">
                    {t(
                      'EyeDropper API stöds inte av denna webbläsare',
                      'EyeDropper API not supported in this browser'
                    )}
                  </span>
                )}
                <input
                  type="text"
                  name="glow_color"
                  value={formData.glow_color || ''}
                  onChange={handleChange}
                  placeholder="#D4AF37"
                  className="editor-input !py-2 font-mono text-xs flex-1 !w-auto min-w-0"
                />
                <div
                  className="w-10 h-10 rounded-md border border-white/20 shadow-lg"
                  style={colorBoxVars}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-6 h-full">
            <div className="flex flex-col flex-1 min-h-0">
              <label className="form-label-gold mb-4">
                {t('Beskrivning (SV)', 'Description (SV)')}
              </label>
              <textarea
                name="description_sv"
                value={formData.description_sv || ''}
                onChange={handleChange}
                className="editor-textarea flex-1 min-h-[150px] resize-none"
              />
            </div>
            <div className="flex flex-col flex-1 min-h-0">
              <label className="form-label-gold mb-4">
                {t('Beskrivning (ENG)', 'Description (ENG)')}
              </label>
              <textarea
                name="description_eng"
                value={formData.description_eng || ''}
                onChange={handleChange}
                className="editor-textarea flex-1 min-h-[150px] resize-none"
              />
            </div>
          </div>
        </div>

        {/* MORE DETAILS */}
        <details className="admin-card-bg p-6 group transition-all">
          <summary className="label cursor-pointer flex items-center gap-3 select-none">
            <span className="group-open:rotate-90 transition-transform inline-block">▶</span>
            {t('Fler detaljer', 'More details')}
          </summary>

          {/* PINTEREST & FACEBOOK EVENT */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
            <div className="field-row">
              <label className="form-label-gold">{t('Pinterest länk', 'Pinterest Link')}</label>
              <input
                type="url"
                name="pinterest_link"
                placeholder="https://..."
                className="editor-input"
                value={formData.pinterest_link || ''}
                onChange={handleChange}
              />
            </div>
            <div className="field-row">
              <label className="form-label-gold">Facebook Event</label>
              <input
                type="url"
                name="facebook_event"
                placeholder="https://..."
                className="editor-input"
                value={formData.facebook_event || ''}
                onChange={handleChange}
              />
            </div>
          </div>

          {/* FACEBOOK ALBUM & PHOTOBOOTH ALBUM */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
            <div className="field-row">
              <label className="form-label-gold">{t('Facebook album', 'Facebook Album')}</label>
              <input
                type="url"
                name="fb_album_url"
                placeholder="https://..."
                className="editor-input"
                value={formData.fb_album_url || ''}
                onChange={handleChange}
              />
            </div>
            <div className="field-row">
              <label className="form-label-gold">
                {t('Fotohörne-album (alla bilder)', 'Photobooth Album (all photos)')}
              </label>
              <input
                type="url"
                name="photobooth_url"
                placeholder="https://..."
                className="editor-input"
                value={formData.photobooth_url || ''}
                onChange={handleChange}
              />
            </div>
          </div>

          {/* TICKET LINK, RELEASE DATE, GUEST LIST & PRICE */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
            <div className="field-row">
              <label className="form-label-gold">{t('Biljettlänk', 'Ticket Link')}</label>
              <input
                type="url"
                name="ticket_url"
                placeholder="https://..."
                className="editor-input"
                value={formData.ticket_url || ''}
                onChange={handleChange}
              />
            </div>
            <div className="field-row">
              <label className="form-label-gold">
                {t('Biljettsläpp (Datum)', 'Ticket Release Date')}
              </label>
              <input
                type="date"
                name="ticket_release_date"
                value={formData.ticket_release_date || ''}
                onChange={handleChange}
                className="editor-input"
              />
            </div>
            <div className="field-row">
              <label className="form-label-gold">{t('Gästlista', 'Guest list')}</label>
              <input
                type="url"
                name="checkin_url"
                placeholder="https://..."
                className="editor-input"
                value={formData.checkin_url || ''}
                onChange={handleChange}
              />
            </div>
            <div className="field-row">
              <label className="form-label-gold">{t('Pris (SEK)', 'Price (SEK)')}</label>
              <input
                type="number"
                name="tickets_price"
                className="editor-input"
                value={formData.tickets_price || ''}
                onChange={(e) =>
                  setFormData({ ...formData, tickets_price: Number(e.target.value) })
                }
              />
            </div>
          </div>
        </details>

        <div className="editor-actions">
          {formData.id && (
            <button onClick={handleDelete} className="btn-red">
              {t('Radera Event', 'Delete Event')}
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={loading || !isReadyToUpload}
            className={!isReadyToUpload ? 'btn-gold opacity-30 cursor-not-allowed' : 'btn-gold'}
          >
            {loading ? t('Sparar...', 'Saving...') : t('Spara Event', 'Save Event')}
          </button>
        </div>
      </div>
    </div>
  )
}
