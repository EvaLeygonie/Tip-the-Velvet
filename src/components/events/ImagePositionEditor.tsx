import { useRef, useState } from 'react'
import { toast } from 'sonner'
import CloudinaryImage from '@/components/CloudinaryImage'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/Button'

interface Props {
  imageId: string
  title?: string
  initialY: number
  // Resolves when saved; rejects (or throws) when saving failed
  onSave: (y: number) => Promise<void>
}

// Admin only: drag the picture up or down inside a window shaped like the archive card's image,
// then save. The window shows exactly what the Events page will crop to.
export const ImagePositionEditor = ({ imageId, title, initialY, onSave }: Props) => {
  const { t } = useLanguage()
  const [y, setY] = useState(initialY)
  const [saving, setSaving] = useState(false)
  const frameRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ startY: number; startPos: number; overflow: number } | null>(null)

  const clamp = (v: number) => Math.min(100, Math.max(0, Math.round(v)))

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const frame = frameRef.current
    const img = frame?.querySelector('img')
    if (!frame || !img || !img.naturalWidth) return
    // The picture is scaled to the frame's width, so this is how far it can move vertically
    const shownHeight = (frame.clientWidth * img.naturalHeight) / img.naturalWidth
    drag.current = {
      startY: e.clientY,
      startPos: y,
      overflow: Math.max(0, shownHeight - frame.clientHeight),
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.overflow <= 0) return
    // Dragging the picture down reveals more of its top, so the position goes down
    setY(clamp(d.startPos - ((e.clientY - d.startY) / d.overflow) * 100))
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp') setY((v) => clamp(v - 5))
    if (e.key === 'ArrowDown') setY((v) => clamp(v + 5))
  }

  const save = async () => {
    setSaving(true)
    try {
      await onSave(y)
      toast.success(t('Bildens placering sparad', 'Image position saved'))
    } catch (err) {
      console.error('Could not save image position:', err)
      toast.error(
        t(
          'Kunde inte spara. Har databasändringen körts?',
          'Could not save. Has the database change been run?'
        )
      )
    } finally {
      setSaving(false)
    }
  }

  const changed = y !== initialY

  return (
    <div className="mx-auto w-full max-w-sm space-y-3 rounded-xl border border-accent/20 bg-background p-4 text-center">
      <p className="text-xs uppercase tracking-widest text-accent/80">
        {title ?? t('Bild i arkivet', 'Archive image')}
      </p>
      <div
        ref={frameRef}
        tabIndex={0}
        role="slider"
        aria-label={t('Bildens placering', 'Image position')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={y}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={onKeyDown}
        className="aspect-video w-full cursor-ns-resize touch-none select-none overflow-hidden rounded-lg border border-accent/30 focus:outline-none focus:ring-1 focus:ring-accent/60"
      >
        <CloudinaryImage
          publicId={imageId}
          width={640}
          height={1200}
          fit
          className="pointer-events-none h-full w-full object-cover"
          style={{ objectPosition: `50% ${y}%` }}
        />
      </div>
      <p className="text-xs italic text-foreground/60">
        {t(
          'Dra bilden uppåt eller nedåt för att välja vad som visas på Event-sidan.',
          'Drag the picture up or down to choose what shows on the Events page.'
        )}
      </p>
      <div className="flex justify-center gap-2">
        <Button
          variant="outline"
          type="button"
          onClick={() => setY(50)}
          className="px-3 py-1 text-xs"
        >
          {t('Mitten', 'Centre')}
        </Button>
        <Button
          variant="gold"
          type="button"
          onClick={save}
          disabled={!changed || saving}
          className="px-4 py-1 text-xs disabled:opacity-40"
        >
          {saving ? t('Sparar...', 'Saving...') : t('Spara', 'Save')}
        </Button>
      </div>
    </div>
  )
}
