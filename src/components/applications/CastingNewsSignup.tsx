import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useLanguage } from '@/contexts/LanguageContext'
import { subscribeToList, type SubscribeResult } from '@/services/newsletterService'
import { useSignupCheck } from '@/hooks/useSignupCheck'
import { SignupCheck } from '@/components/SignupCheck'
import { Button } from '@/components/ui/Button'
import { TextInput } from '@/components/ui/Field'

export const CastingNewsSignup = () => {
  const { language, t } = useLanguage()
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | SubscribeResult>('idle')

  const check = useSignupCheck()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setStatus('loading')
    try {
      setStatus(await subscribeToList(email, language, 'casting', false, check.proof))
      setEmail('')
    } catch (err) {
      console.error(err)
      setStatus('error')
    } finally {
      check.reset()
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      onFocus={check.start}
      className="relative mt-6 max-w-sm mx-auto space-y-3"
    >
      <label htmlFor="casting-news-email" className="form-label-gold block">
        {t('Få mejl när nästa casting öppnar', 'Get an email when casting opens')}
      </label>
      <TextInput
        id="casting-news-email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder={t('Din e-post', 'Your email')}
        required
      />
      <SignupCheck check={check} />
      <Button
        variant="gold"
        type="submit"
        className="w-full"
        disabled={status === 'loading' || (check.active && !check.ready)}
      >
        {status === 'loading' ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          t('Sätt upp mig på listan', 'Put me on the list')
        )}
      </Button>
      <p className="text-sm text-foreground/70" aria-live="polite">
        {status === 'error' ? (
          <span className="text-red-400">
            {t('Något gick fel, försök igen.', 'Something went wrong, please try again.')}
          </span>
        ) : status === 'confirm_needed' ? (
          t(
            'Kolla din inkorg och bekräfta din adress.',
            'Check your inbox to confirm your address.'
          )
        ) : status === 'idle' || status === 'loading' ? (
          t(
            'Dina uppgifter hanteras säkert av Tip the Velvet.',
            'Your info is securely managed by Tip the Velvet.'
          )
        ) : (
          t('Du står på listan! ✦', "You're on the list! ✦")
        )}
      </p>
    </form>
  )
}
