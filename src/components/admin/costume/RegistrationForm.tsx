import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useLanguage } from '@/contexts/LanguageContext'
import { nextFreeNumber, type Contestant } from '@/lib/costume'
import { addContestant, setContestantPhoto } from '@/services/costumeService'
import { PhotoButton } from '@/components/admin/costume/PhotoButton'
import { Button } from '@/components/ui/Button'
import { TextInput } from '@/components/ui/Field'

// Signs one contestant up. Used on the page itself and, with large fields, on the iPad at the
// contest table.
export const RegistrationForm = ({
  eventId,
  contestants,
  large = false,
  onSaved,
}: {
  eventId: string
  contestants: Contestant[]
  large?: boolean
  onSaved: () => Promise<unknown>
}) => {
  const { t } = useLanguage()
  // Empty means "the next free number"
  const [number, setNumber] = useState('')
  const [name, setName] = useState('')
  const [comment, setComment] = useState('')
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const size = large ? 'md' : 'sm'
  const chosen = number ? Number(number) : nextFreeNumber(contestants)

  useEffect(() => {
    if (photo) return () => URL.revokeObjectURL(photo.url)
  }, [photo])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (contestants.some((c) => c.number === chosen)) {
      toast.error(t(`Nummer ${chosen} är upptaget.`, `Number ${chosen} is taken.`))
      return
    }
    setSaving(true)
    try {
      const saved = await addContestant({
        event_id: eventId,
        number: chosen,
        name: name.trim(),
        comment: comment.trim() || null,
      })
      if (photo) {
        try {
          await setContestantPhoto(saved, photo.file)
        } catch (err) {
          console.error(err)
          toast.error(
            t(
              'Anmälan sparades, men inte fotot. Ta om det i listan.',
              'The sign-up was saved, but not the photo. Take it again in the list.'
            )
          )
        }
      }
      toast.success(t(`Nummer ${chosen} anmäld!`, `Number ${chosen} signed up!`))
      setNumber('')
      setName('')
      setComment('')
      setPhoto(null)
      await onSaved()
    } catch (err) {
      console.error(err)
      toast.error(
        t('Kunde inte spara. Numret kan vara upptaget.', 'Could not save. The number may be taken.')
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className={large ? 'space-y-4' : 'flex flex-wrap items-end gap-3'}>
      <PhotoButton
        preview={photo?.url}
        onPick={(file) => setPhoto({ file, url: URL.createObjectURL(file) })}
        className={large ? 'mx-auto h-40 w-40' : 'h-16 w-16'}
      />
      <label className={large ? 'block space-y-1' : 'w-20 space-y-1'}>
        <span className="form-label-gold block">{t('Nummer', 'Number')}</span>
        <TextInput
          size={size}
          type="number"
          min={1}
          max={99}
          value={number}
          placeholder={String(nextFreeNumber(contestants))}
          onChange={(e) => setNumber(e.target.value)}
          className="w-full"
        />
      </label>
      <label className={large ? 'block space-y-1' : 'min-w-[10rem] flex-1 space-y-1'}>
        <span className="form-label-gold block">{t('Namn', 'Name')}</span>
        <TextInput
          size={size}
          required
          value={name}
          placeholder={t('Förnamn eller smeknamn', 'First name or nickname')}
          onChange={(e) => setName(e.target.value)}
          className="w-full"
        />
      </label>
      <label className={large ? 'block space-y-1' : 'min-w-[12rem] flex-[2] space-y-1'}>
        <span className="form-label-gold block">{t('Egengjort?', 'Made yourself?')}</span>
        <TextInput
          size={size}
          value={comment}
          placeholder={t('Vad har du gjort själv?', 'What did you make?')}
          onChange={(e) => setComment(e.target.value)}
          className="w-full"
        />
      </label>
      <Button type="submit" disabled={saving} className={large ? 'w-full' : ''}>
        {saving ? t('Sparar...', 'Saving...') : t('Anmäl', 'Sign up')}
      </Button>
    </form>
  )
}
