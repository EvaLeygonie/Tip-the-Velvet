import { useState } from 'react'

// Public key for Cloudflare's robot check. Without it, the forms work with only the trap field.
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined

// Bot protection for the email signup forms, shown with <SignupCheck />
export const useSignupCheck = () => {
  const [active, setActive] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [trap, setTrap] = useState('')

  return {
    active,
    // Cloudflare is only loaded once someone starts on the form
    start: () => setActive(true),
    ready: !TURNSTILE_SITE_KEY || token !== null,
    failed,
    attempt,
    trap,
    setTrap,
    setToken: (value: string | null) => {
      setToken(value)
      if (value) setFailed(false)
    },
    fail: () => setFailed(true),
    // What the signup request sends along
    proof: { token, trap },
    // Each token works once
    reset: () => {
      setToken(null)
      setAttempt((n) => n + 1)
    },
  }
}
