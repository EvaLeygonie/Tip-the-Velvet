import { Camera, Loader2 } from 'lucide-react'
import CloudinaryImage from '@/components/CloudinaryImage'
import { useLanguage } from '@/contexts/LanguageContext'

// Shows the registration photo, or a camera. On an iPad it opens the camera directly.
export const PhotoButton = ({
  publicId,
  preview,
  busy,
  onPick,
  className = 'h-16 w-16',
}: {
  publicId?: string | null
  // A photo chosen but not uploaded yet
  preview?: string | null
  busy?: boolean
  onPick: (file: File) => void
  className?: string
}) => {
  const { t } = useLanguage()
  return (
    <label
      title={t('Ta foto', 'Take photo')}
      className={`relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-accent/30 bg-black/40 text-accent hover:border-accent ${className}`}
    >
      {busy ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : preview ? (
        <img src={preview} alt="" className="h-full w-full object-cover" />
      ) : publicId ? (
        <CloudinaryImage
          publicId={publicId}
          width={200}
          height={200}
          className="h-full w-full object-cover"
        />
      ) : (
        <Camera className="h-6 w-6" />
      )}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        aria-label={t('Ta foto', 'Take photo')}
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onPick(file)
          e.target.value = ''
        }}
      />
    </label>
  )
}
