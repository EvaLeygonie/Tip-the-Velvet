import { useEffect, useRef, useState } from 'react'

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

type Turnstile = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string
      theme: 'dark'
      language: string
      size: 'flexible'
      appearance: 'interaction-only'
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': () => void
    }
  ) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

type TurnstileWidgetProps = {
  siteKey: string
  language: string
  onToken: (token: string | null) => void
  onError: () => void
}

// Cloudflare's "I'm not a robot" check. Each token works once, so remount the
// component (change its `key`) after every login attempt to get a new one.
export const TurnstileWidget = ({ siteKey, language, onToken, onError }: TurnstileWidgetProps) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const callbacks = useRef({ onToken, onError })
  // Cloudflare only shows the box when it wants a click, so the frame follows the box's size.
  // Never hide the container itself: that would hide the box someone needs to click.
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    callbacks.current = { onToken, onError }
  })

  useEffect(() => {
    if (!containerRef.current || !window.ResizeObserver) return
    const observer = new ResizeObserver(([entry]) => setIsVisible(entry.contentRect.height > 10))
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let widgetId: string | undefined

    const render = () => {
      if (!window.turnstile || !containerRef.current || widgetId) return
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: 'dark',
        language,
        size: 'flexible',
        appearance: 'interaction-only',
        callback: (token) => callbacks.current.onToken(token),
        'expired-callback': () => callbacks.current.onToken(null),
        'error-callback': () => {
          callbacks.current.onToken(null)
          // The box can be hidden when this happens, so the page has to say something
          callbacks.current.onError()
        },
      })
    }

    const handleError = () => {
      // Remove the failed tag so the next visit to the page tries again
      script?.remove()
      callbacks.current.onError()
    }

    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_URL}"]`)
    if (!window.turnstile) {
      if (!script) {
        script = document.createElement('script')
        script.src = SCRIPT_URL
        script.async = true
        document.head.appendChild(script)
      }
      script.addEventListener('load', render)
      script.addEventListener('error', handleError)
    }
    render()

    return () => {
      script?.removeEventListener('load', render)
      script?.removeEventListener('error', handleError)
      if (widgetId) window.turnstile?.remove(widgetId)
    }
  }, [siteKey, language])

  return (
    <div
      ref={containerRef}
      className={isVisible ? 'overflow-hidden rounded-xl border border-accent/30' : '!mt-0'}
    />
  )
}
