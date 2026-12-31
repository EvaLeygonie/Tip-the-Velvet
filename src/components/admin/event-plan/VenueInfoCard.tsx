import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { updateVenueInfo, type EventAccessFields } from '@/services/eventInfoService'
import { cleanVenueNote } from '@/lib/eventInfo'
import { Button } from '@/components/ui/Button'
import { TextInput, TextArea } from '@/components/ui/Field'

type Venue = NonNullable<EventAccessFields['venue']>

interface VenueInfoCardProps {
  venue: Venue
  onSaved: (venue: Venue) => void
  // Emails the code to everyone working the event.
  onSendCode: () => void
}

// The venue's details as they show on every info page: practical info (sv/eng) plus the entrance
// code. They live on the venue itself (also editable under Contacts → Venues), so editing here
// updates every event at that venue. The code is withheld on the pages until 38h before start.
export const VenueInfoCard = ({ venue, onSaved, onSendCode }: VenueInfoCardProps) => {
  const { t } = useLanguage()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [doorCode, setDoorCode] = useState(venue.door_code ?? '')
  const [nearestStop, setNearestStop] = useState(venue.nearest_stop ?? '')
  const [infoSv, setInfoSv] = useState(cleanVenueNote(venue.practical_info_sv))
  const [infoEng, setInfoEng] = useState(cleanVenueNote(venue.practical_info_eng))

  const handleSave = async () => {
    setSaving(true)
    try {
      const patch = {
        door_code: doorCode.trim() || null,
        nearest_stop: nearestStop.trim() || null,
        practical_info_sv: infoSv.trim() || null,
        practical_info_eng: infoEng.trim() || null,
      }
      await updateVenueInfo(venue.id, patch)
      onSaved({ ...venue, ...patch })
      setEditing(false)
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte spara.', 'Could not save.'))
    } finally {
      setSaving(false)
    }
  }

  if (!editing) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => setEditing(true)}
        onKeyDown={(e) => e.key === 'Enter' && setEditing(true)}
        className="admin-panel velvet-surface p-4 cursor-pointer hover:bg-accent/5"
      >
        <div className="flex items-center gap-3 text-sm text-foreground">
          <span className="min-w-0 truncate">
            {t('Platsinfo', 'Venue details')} ·{' '}
            <Link
              to="/admin/contacts"
              state={{ tab: 'venues', search: venue.name }}
              onClick={(e) => e.stopPropagation()}
              title={t('Öppna platsen i Kontakter', 'Open the venue in Contacts')}
              className="hover:text-accent hover:underline"
            >
              {venue.name}
            </Link>
          </span>
          <span className="ml-auto flex flex-wrap items-center justify-end gap-x-3 min-w-0 text-xs">
            <span className={venue.nearest_stop ? 'text-foreground/80' : 'text-amber-400'}>
              {t('Hållplats', 'Stop')}: {venue.nearest_stop || t('saknas', 'missing')}
            </span>
            <span className="text-foreground/30">·</span>
            <span className={venue.door_code ? 'text-foreground/80' : 'text-foreground/50'}>
              {t('Portkod', 'Entrance code')}: {venue.door_code || t('ingen än', 'none yet')}
            </span>
          </span>
        </div>
        {venue.door_code && (
          <div className="flex justify-end pt-2">
            <Button
              variant="outline"
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSendCode()
              }}
              onKeyDown={(e) => e.stopPropagation()}
              className="text-xs py-1 px-3 min-h-0"
            >
              {t('Mejla koden till alla som jobbar', 'Email the code to everyone working')}
            </Button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="admin-panel velvet-surface p-4 space-y-3">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setEditing(false)}
        onKeyDown={(e) => e.key === 'Enter' && setEditing(false)}
        className="text-foreground text-sm cursor-pointer"
      >
        {t('Platsinfo', 'Venue details')} · {venue.name}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="form-label-gold block">
            {t('Närmaste hållplats (visas för alla)', 'Nearest stop (shown to everyone)')}
          </label>
          <TextInput
            size="sm"
            type="text"
            value={nearestStop}
            onChange={(e) => setNearestStop(e.target.value)}
            className="h-9"
          />
        </div>
        <div className="space-y-1">
          <label className="form-label-gold block">
            {t(
              'Portkod (visas dagen före, när den finns)',
              'Entrance code (shown the day before, once set)'
            )}
          </label>
          <TextInput
            size="sm"
            type="text"
            value={doorCode}
            onChange={(e) => setDoorCode(e.target.value)}
            className="h-9"
          />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="form-label-gold block">
            {t('Info till artisterna (svenska)', 'Info for the artists (Swedish)')}
          </label>
          <TextArea size="sm" rows={6} value={infoSv} onChange={(e) => setInfoSv(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="form-label-gold block">
            {t('Info till artisterna (engelska)', 'Info for the artists (English)')}
          </label>
          <TextArea
            size="sm"
            rows={6}
            value={infoEng}
            onChange={(e) => setInfoEng(e.target.value)}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-accent/10">
        <Button
          variant="outline"
          type="button"
          onClick={() => setEditing(false)}
          className="text-xs py-2 px-4"
        >
          {t('Avbryt', 'Cancel')}
        </Button>
        <Button
          variant="outline"
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="!bg-[rgba(212,175,55,0.9)] !text-black text-xs py-2 px-4"
        >
          {saving ? t('Sparar…', 'Saving…') : t('Spara', 'Save')}
        </Button>
      </div>
    </div>
  )
}
