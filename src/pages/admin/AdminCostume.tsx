import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowUp, Plus, Tablet, Trash2, X } from 'lucide-react'
import { useLanguage } from '@/contexts/LanguageContext'
import { useCurrentEvent } from '@/contexts/CurrentEventContext'
import { useConfirm } from '@/contexts/ConfirmContext'
import { EventPicker } from '@/components/admin/EventPicker'
import { PhotoButton } from '@/components/admin/costume/PhotoButton'
import { RegistrationForm } from '@/components/admin/costume/RegistrationForm'
import {
  assignChoice,
  categoryWinners,
  mentionCandidates,
  type Contestant,
  type JuryStatus,
} from '@/lib/costume'
import {
  addCategory,
  deleteCategory,
  deleteContestant,
  getCostumeData,
  removePhoto,
  setContestantPhoto,
  updateCategory,
  updateContestant,
} from '@/services/costumeService'
import { Button, IconButton } from '@/components/ui/Button'
import { TextInput, SelectField } from '@/components/ui/Field'

const JURY_CHOICES: { key: JuryStatus; sv: string; eng: string; active: string }[] = [
  { key: 'yes', sv: 'Ja', eng: 'Yes', active: 'border-green-500 bg-green-500/20 text-green-300' },
  {
    key: 'maybe',
    sv: 'Kanske',
    eng: 'Maybe',
    active: 'border-amber-500 bg-amber-500/20 text-amber-300',
  },
  { key: 'no', sv: 'Nej', eng: 'No', active: 'border-red-500 bg-red-500/20 text-red-300' },
]

export const AdminCostume = () => {
  const { t } = useLanguage()
  const confirm = useConfirm()
  const { selectedEventId } = useCurrentEvent()
  const [tableMode, setTableMode] = useState(false)
  const [newCategory, setNewCategory] = useState('')
  const [busyPhoto, setBusyPhoto] = useState('')

  // Several devices are used during the evening, so the list keeps itself up to date
  const { data, isError, refetch } = useQuery({
    queryKey: ['costume', selectedEventId],
    queryFn: () => getCostumeData(selectedEventId),
    enabled: Boolean(selectedEventId),
    refetchInterval: 5000,
  })
  const contestants = data?.contestants ?? []
  const categories = data?.categories ?? []
  const mentions = mentionCandidates(contestants)

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action()
    } catch (err) {
      console.error(err)
      toast.error(t('Kunde inte spara.', 'Could not save.'))
    }
    await refetch()
  }

  const setStatus = (c: Contestant, status: JuryStatus) => {
    const next = c.jury_status === status ? 'undecided' : status
    const isPicked = next === 'yes' || next === 'maybe'
    void run(() =>
      updateContestant(c.id, {
        jury_status: next,
        // A category or a mention only means something for someone still in the running
        ...(isPicked ? {} : { jury_category_id: null, mention_rank: null }),
      })
    )
  }

  const remove = async (c: Contestant) => {
    const ok = await confirm({
      message: t(
        `Ta bort nummer ${c.number} (${c.name}) och fotot?`,
        `Remove number ${c.number} (${c.name}) and the photo?`
      ),
      destructive: true,
    })
    if (ok) void run(() => deleteContestant(c))
  }

  const withPhoto = contestants.filter((c) => c.photo_public_id)
  const removeAllPhotos = async () => {
    const ok = await confirm({
      message: t(
        `Radera alla ${withPhoto.length} anmälningsfoton för gott? Namnen ligger kvar.`,
        `Delete all ${withPhoto.length} registration photos for good? The names stay.`
      ),
      destructive: true,
    })
    if (ok)
      void run(async () => {
        for (const c of withPhoto) await removePhoto(c)
      })
  }

  const moveUp = (index: number) => {
    const order = [...mentions]
    ;[order[index - 1], order[index]] = [order[index], order[index - 1]]
    void run(async () => {
      for (const [i, c] of order.entries()) await updateContestant(c.id, { mention_rank: i + 1 })
    })
  }

  const label = (c: Contestant) => `#${c.number} ${c.name}`

  return (
    <div className="page-shell">
      <div className="bg-glow-spot" />
      <h1>{t('Dräkttävling', 'Costume competition')}</h1>
      <div className="gold-divider" />

      <EventPicker />

      {isError && (
        <p className="velvet-warning-box text-sm max-w-xl mx-auto">
          {t(
            'Kunde inte läsa in tävlingen. Har docs/costume-competition.sql körts?',
            'Could not load the competition. Has docs/costume-competition.sql been run?'
          )}
        </p>
      )}

      {data && (
        <div className="max-w-5xl mx-auto px-4 space-y-8 mb-12">
          <section className="admin-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-decorative text-xl">{t('Ny anmälan', 'New sign-up')}</h2>
              <Button
                variant="outline"
                type="button"
                className="flex items-center gap-2 text-xs !px-4 !py-1.5"
                onClick={() => setTableMode(true)}
              >
                <Tablet className="h-4 w-4" />
                {t('Anmälningsläge (iPad)', 'Sign-up mode (iPad)')}
              </Button>
            </div>
            <RegistrationForm
              key={selectedEventId}
              eventId={selectedEventId}
              contestants={contestants}
              onSaved={refetch}
            />
          </section>

          <section className="admin-panel p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-decorative text-xl">
                {t('Deltagare', 'Contestants')} ({contestants.length})
              </h2>
              {withPhoto.length > 0 && (
                <Button variant="subtle" type="button" onClick={() => void removeAllPhotos()}>
                  {t('Radera foton', 'Delete photos')}
                </Button>
              )}
            </div>
            {contestants.length === 0 && (
              <p className="text-sm text-foreground/50">
                {t('Ingen är anmäld än.', 'Nobody has signed up yet.')}
              </p>
            )}
            <ul className="divide-y divide-accent/10">
              {contestants.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="w-8 text-center font-decorative text-2xl text-accent">
                    {c.number}
                  </span>
                  <PhotoButton
                    publicId={c.photo_public_id}
                    busy={busyPhoto === c.id}
                    onPick={(file) => {
                      setBusyPhoto(c.id)
                      void run(() => setContestantPhoto(c, file)).finally(() => setBusyPhoto(''))
                    }}
                  />
                  <div className="min-w-[10rem] flex-1 space-y-1">
                    <TextInput
                      size="xs"
                      key={`name-${c.name}`}
                      defaultValue={c.name}
                      aria-label={t('Namn', 'Name')}
                      className="w-full"
                      onBlur={(e) => {
                        const name = e.target.value.trim()
                        if (name !== c.name) void run(() => updateContestant(c.id, { name }))
                      }}
                    />
                    <TextInput
                      size="xs"
                      key={`comment-${c.comment}`}
                      defaultValue={c.comment ?? ''}
                      aria-label={t('Egengjort', 'Made themselves')}
                      placeholder={t('Egengjort?', 'Made themselves?')}
                      className="w-full"
                      onBlur={(e) => {
                        const comment = e.target.value.trim() || null
                        if (comment !== c.comment)
                          void run(() => updateContestant(c.id, { comment }))
                      }}
                    />
                  </div>
                  <div className="flex gap-1">
                    {JURY_CHOICES.map((choice) => (
                      <button
                        key={choice.key}
                        type="button"
                        aria-pressed={c.jury_status === choice.key}
                        onClick={() => setStatus(c, choice.key)}
                        className={`rounded border px-3 py-1.5 text-xs ${
                          c.jury_status === choice.key
                            ? choice.active
                            : 'border-accent/20 text-foreground/60 hover:border-accent/60'
                        }`}
                      >
                        {t(choice.sv, choice.eng)}
                      </button>
                    ))}
                  </div>
                  <div className="w-full sm:w-56">
                    {(c.jury_status === 'yes' || c.jury_status === 'maybe') && (
                      <SelectField
                        size="xs"
                        className="w-full"
                        aria-label={t('Kategori', 'Category')}
                        value={c.mention_rank !== null ? 'mention' : (c.jury_category_id ?? '')}
                        onChange={(e) =>
                          void run(() =>
                            updateContestant(c.id, assignChoice(contestants, c, e.target.value))
                          )
                        }
                      >
                        <option value="">{t('Välj kategori', 'Pick a category')}</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                        <option value="mention">
                          {t('Hedersomnämnande', 'Honorable mention')}
                        </option>
                      </SelectField>
                    )}
                  </div>
                  <IconButton
                    type="button"
                    title={t('Ta bort', 'Remove')}
                    aria-label={t('Ta bort', 'Remove')}
                    onClick={() => void remove(c)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </li>
              ))}
            </ul>
          </section>

          <section className="admin-panel p-5 sm:p-6 space-y-4">
            <h2 className="font-decorative text-xl">{t('Juryns val', "The jury's picks")}</h2>
            <ul className="space-y-3">
              {categories.map((category) => {
                const winners = categoryWinners(contestants, category.id)
                return (
                  <li key={category.id} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <TextInput
                        size="xs"
                        key={category.name}
                        defaultValue={category.name}
                        aria-label={t('Kategorins namn', 'Category name')}
                        className="min-w-0 flex-1"
                        onBlur={(e) => {
                          const name = e.target.value.trim()
                          if (name && name !== category.name)
                            void run(() => updateCategory(category.id, { name }))
                        }}
                      />
                      <SelectField
                        size="xs"
                        aria-label={t('Antal vinnare', 'Number of winners')}
                        value={category.slots}
                        onChange={(e) =>
                          void run(() =>
                            updateCategory(category.id, { slots: Number(e.target.value) })
                          )
                        }
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? t('vinnare', 'winner') : t('vinnare', 'winners')}
                          </option>
                        ))}
                      </SelectField>
                      <IconButton
                        type="button"
                        title={t('Ta bort kategorin', 'Remove category')}
                        aria-label={t('Ta bort kategorin', 'Remove category')}
                        onClick={() => void run(() => deleteCategory(category.id))}
                      >
                        <X className="h-4 w-4" />
                      </IconButton>
                    </div>
                    <p
                      className={`text-sm ${
                        winners.length === category.slots ? 'text-foreground' : 'text-amber-400'
                      }`}
                    >
                      {winners.length > 0
                        ? winners.map(label).join(', ')
                        : t('Ingen vinnare än', 'No winner yet')}
                      {winners.length > category.slots && ` (${t('för många', 'too many')})`}
                    </p>
                  </li>
                )
              })}
            </ul>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const name = newCategory.trim()
                if (!name) return
                setNewCategory('')
                const last = Math.max(0, ...categories.map((c) => c.sort_order))
                void run(() => addCategory(selectedEventId, name, last + 1))
              }}
            >
              <TextInput
                size="sm"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder={t('Ny kategori', 'New category')}
                aria-label={t('Ny kategori', 'New category')}
                className="min-w-0 flex-1"
              />
              <Button variant="small" type="submit" className="flex items-center gap-1">
                <Plus className="h-3.5 w-3.5" />
                {t('Lägg till', 'Add')}
              </Button>
            </form>

            <div className="space-y-1 border-t border-accent/10 pt-4">
              <h3 className="form-label-gold">{t('Hedersomnämnande', 'Honorable mention')}</h3>
              {mentions.length === 0 ? (
                <p className="text-sm text-foreground/50">
                  {t(
                    'Välj gärna en förstahand och en eller två reserver.',
                    'Pick a first choice and one or two reserves.'
                  )}
                </p>
              ) : (
                <ol className="space-y-1">
                  {mentions.map((c, i) => (
                    <li key={c.id} className="flex items-center gap-3 text-sm">
                      <span className="w-20 text-foreground/50">
                        {i === 0 ? t('Förstahand', 'First') : `${t('Reserv', 'Reserve')} ${i}`}
                      </span>
                      <span>{label(c)}</span>
                      {i > 0 && (
                        <IconButton
                          type="button"
                          title={t('Flytta upp', 'Move up')}
                          aria-label={t('Flytta upp', 'Move up')}
                          onClick={() => moveUp(i)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </IconButton>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
        </div>
      )}

      {tableMode && data && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-background p-6">
          <div className="mx-auto max-w-lg space-y-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-decorative text-2xl">
                {t('Anmäl dig till tävlingen', 'Sign up for the competition')}
              </h2>
              <IconButton
                type="button"
                title={t('Stäng', 'Close')}
                aria-label={t('Stäng', 'Close')}
                onClick={() => setTableMode(false)}
              >
                <X className="h-5 w-5" />
              </IconButton>
            </div>
            <RegistrationForm
              key={selectedEventId}
              eventId={selectedEventId}
              contestants={contestants}
              onSaved={refetch}
              large
            />
            <p className="text-center text-sm text-foreground/50">
              {contestants.length} {t('anmälda', 'signed up')}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
