import { TurnstileWidget } from '@/components/admin/TurnstileWidget'
import { useLanguage } from '@/contexts/LanguageContext'
import { TURNSTILE_SITE_KEY, type useSignupCheck } from '@/hooks/useSignupCheck'
import { TextInput } from '@/components/ui/Field'

export const SignupCheck = ({ check }: { check: ReturnType<typeof useSignupCheck> }) => {
  const { t, language } = useLanguage()

  return (
    <>
      {/* A trap: people never see or reach this field, but form-filling bots fill it in */}
      <TextInput
        variant="bare"
        type="text"
        name="hp_field"
        value={check.trap}
        onChange={(e) => check.setTrap(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="!absolute !-left-[9999px] !h-px !w-px opacity-0"
      />
      {TURNSTILE_SITE_KEY && check.active && (
        <TurnstileWidget
          key={check.attempt}
          siteKey={TURNSTILE_SITE_KEY}
          language={language === 'sv' ? 'sv' : 'en'}
          onToken={check.setToken}
          onError={check.fail}
        />
      )}
      {check.failed && (
        <p className="text-sm text-red-400">
          {t(
            'Robotkontrollen kunde inte laddas. Ladda om sidan och försök igen.',
            'The robot check could not load. Reload the page and try again.'
          )}
        </p>
      )}
    </>
  )
}
