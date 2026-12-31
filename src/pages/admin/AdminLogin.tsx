import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/contexts/LanguageContext'
import { toast } from 'sonner'
import { Lock, Mail, ArrowLeft } from 'lucide-react'
import { AuthLayout } from '@/components/admin/AuthLayout'
import { PasswordInput } from '@/components/admin/PasswordInput'
import { TurnstileWidget } from '@/components/admin/TurnstileWidget'
import { Button } from '@/components/ui/Button'
import { TextInput } from '@/components/ui/Field'

// Public key for the robot check. Without it, the login page works without the check.
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined

export const AdminLogin = () => {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
        options: { captchaToken: captchaToken ?? undefined },
      })

      if (error) throw error

      toast.success(t('Välkommen tillbaka!', 'Welcome back!'))

      const redirectTo = searchParams.get('redirectTo')

      if (redirectTo) {
        navigate(redirectTo)
      } else {
        navigate('/admin')
      }
    } catch (error: unknown) {
      let errorMessage = t('Ett oväntat fel uppstod', 'An unexpected error occurred')

      if (error instanceof Error) {
        const msg = error.message

        if (msg === 'Invalid login credentials') {
          errorMessage = t('Fel e-post eller lösenord', 'Invalid email or password')
        } else if (msg === 'Email not confirmed') {
          errorMessage = t('E-postadressen är inte bekräftad', 'Email not confirmed')
        } else if (msg.toLowerCase().includes('captcha')) {
          errorMessage = t(
            'Robotkontrollen misslyckades. Försök igen.',
            'The robot check failed. Please try again.'
          )
        } else if (msg.includes('rate limit')) {
          errorMessage = t(
            'För många inloggningsförsök. Vänta en stund.',
            'Too many login attempts. Please wait.'
          )
        }
      }

      toast.error(`${t('Inloggning misslyckades', 'Login failed')}: ${errorMessage}`)
    } finally {
      setIsLoading(false)
      // A token only works once
      setCaptchaToken(null)
      setAttempt((n) => n + 1)
    }
  }

  return (
    <AuthLayout>
      <form onSubmit={handleLogin} className="space-y-6">
        <div className="space-y-2">
          <label htmlFor="email" className="form-label-gold">
            {t('E-post', 'Email')}
          </label>
          <div className="relative">
            <Mail className="login-icons" size={18} />
            <TextInput
              variant="bare"
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@tipthevelvet.se"
              className="login-input"
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="form-label-gold">
            {t('Lösenord', 'Password')}
          </label>
          <div className="relative">
            <Lock className="login-icons z-10" size={18} />
            <PasswordInput
              variant="bare"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="login-input"
              required
            />
          </div>
        </div>

        {TURNSTILE_SITE_KEY && (
          <TurnstileWidget
            key={attempt}
            siteKey={TURNSTILE_SITE_KEY}
            language={language === 'sv' ? 'sv' : 'en'}
            onToken={setCaptchaToken}
            onError={() =>
              toast.error(
                t(
                  'Robotkontrollen fungerar inte just nu. Ladda om sidan.',
                  'The robot check is not working right now. Reload the page.'
                ),
                { id: 'turnstile' }
              )
            }
          />
        )}

        <Button
          variant="gold"
          type="submit"
          disabled={isLoading || (!!TURNSTILE_SITE_KEY && !captchaToken)}
          className="w-full disabled:opacity-60"
        >
          {isLoading
            ? t('Öppnar ridån...', 'Opening the curtain...')
            : t('Lyft på ridån', 'Enter backstage')}
        </Button>
      </form>

      <button onClick={() => navigate('/')} className="link-back">
        <ArrowLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
        {t('Tillbaka till publika sidan', 'Back to public page')}
      </button>
    </AuthLayout>
  )
}
