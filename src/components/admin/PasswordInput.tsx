import { useState, type ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useLanguage } from '@/contexts/LanguageContext'
import { TextInput } from '@/components/ui/Field'

// variant="bare" for the login card, which brings its own field style
type PasswordInputProps = Omit<ComponentProps<typeof TextInput>, 'type'>

// Password field with an eye button that shows or hides what has been typed
export const PasswordInput = ({ className = '', ...props }: PasswordInputProps) => {
  const { t } = useLanguage()
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye

  return (
    <div className="relative">
      <TextInput
        {...props}
        type={visible ? 'text' : 'password'}
        className={`${className} !pr-12`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={
          visible ? t('Dölj lösenord', 'Hide password') : t('Visa lösenord', 'Show password')
        }
        className="absolute right-4 top-1/2 -translate-y-1/2 text-accent/50 hover:text-accent transition-colors"
      >
        <Icon size={18} />
      </button>
    </div>
  )
}
