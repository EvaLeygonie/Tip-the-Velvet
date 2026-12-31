import { Link } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { useCurrentEvent } from '@/contexts/CurrentEventContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/Button'
import { SelectField } from '@/components/ui/Field'

// An extra "all events" choice at the top of the list, for pages that also have a view across every
// show (the Economy overview). The page keeps track of whether it is active; picking any single event
// switches it off again.
interface AllEventsOption {
  label: string
  // The button beside the list: "show all" while one event is shown, "show one" while all are shown.
  // The second goes back to the event that was open before, which the page never stops remembering.
  buttonLabel: string
  backLabel: string
  active: boolean
  onChange: (active: boolean) => void
}

interface EventPickerProps {
  className?: string
  allOption?: AllEventsOption
  // For a page that picks its own event without changing the one selected on the other pages.
  value?: string
  onChange?: (id: string) => void
  upcomingOnly?: boolean
}

const ALL_VALUE = '__all__'

export const EventPicker = ({
  className,
  allOption,
  value,
  onChange,
  upcomingOnly,
}: EventPickerProps) => {
  const context = useCurrentEvent()
  const { upcomingEvents } = context
  const archivedEvents = upcomingOnly ? [] : context.archivedEvents
  const selectedEventId = value ?? context.selectedEventId
  const selectedEvent = [...upcomingEvents, ...archivedEvents].find((e) => e.id === selectedEventId)
  const setSelectedEventId = onChange ?? context.setSelectedEventId
  const { t } = useLanguage()

  if (upcomingEvents.length === 0 && archivedEvents.length === 0) return null

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (e.target.value === ALL_VALUE) {
      allOption?.onChange(true)
      return
    }
    setSelectedEventId(e.target.value)
    allOption?.onChange(false)
  }

  return (
    <div className={className ?? 'max-w-md mx-auto my-8 space-y-2 text-center relative z-10'}>
      <label className="form-label-gold block">
        {t('Välj show / event', 'Select show / event')}
      </label>
      <div className="relative">
        <SelectField
          value={allOption?.active ? ALL_VALUE : selectedEventId}
          onChange={handleChange}
          // Room on the right for the edit icon, which sits inside the box beside the arrow
          className="text-center !pl-10 !pr-20 truncate"
        >
          {allOption && <option value={ALL_VALUE}>{allOption.label}</option>}
          {!selectedEvent && !allOption?.active && (
            <option value={selectedEventId}>{t('Välj event', 'Select event')}</option>
          )}
          {upcomingEvents.length > 0 && (
            <optgroup label={t('✨ Kommande Event', '✨ Upcoming Events')}>
              {upcomingEvents.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  {evt.status === 'draft' ? `${t('Utkast', 'Draft')}: ` : ''}
                  {evt.title} ({evt.event_start?.split('T')[0] ?? t('datum ej satt', 'no date yet')}
                  )
                </option>
              ))}
            </optgroup>
          )}
          {archivedEvents.length > 0 && (
            <optgroup label={t('📜 Arkiverade Event', '📜 Archived Events')}>
              {archivedEvents.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  {evt.title} ({evt.event_start?.split('T')[0]})
                </option>
              ))}
            </optgroup>
          )}
        </SelectField>
        {selectedEvent?.slug && !allOption?.active && (
          <Link
            to={`/admin/event-editor/${selectedEvent.slug}`}
            title={t('Redigera eventet', 'Edit the event')}
            aria-label={t('Redigera eventet', 'Edit the event')}
            className="absolute right-10 top-1/2 -translate-y-1/2 p-1.5 rounded text-accent hover:bg-accent hover:text-black transition-colors"
          >
            <Pencil className="h-4 w-4" />
          </Link>
        )}
      </div>
      {allOption && (
        <Button
          variant="outline"
          type="button"
          onClick={() => allOption.onChange(!allOption.active)}
          className="text-xs !px-4 !py-1.5 whitespace-nowrap"
        >
          {allOption.active ? allOption.backLabel : allOption.buttonLabel}
        </Button>
      )}
    </div>
  )
}
