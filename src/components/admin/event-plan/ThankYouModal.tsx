import { useState } from 'react'
import { createPortal } from 'react-dom'
import { jsPDF } from 'jspdf'
import { useLanguage } from '@/contexts/LanguageContext'
import { thankYouText, type ThankYouNames } from '@/lib/showNight'
import { Button } from '@/components/ui/Button'
import { TextArea } from '@/components/ui/Field'

interface ThankYouModalProps {
  eventTitle: string
  names: ThankYouNames
  onClose: () => void
}

const downloadPdf = (title: string, eventTitle: string, text: string) => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  doc.setFont('times', 'bold')
  doc.setFontSize(24)
  doc.text(title, 16, 22)
  doc.setFont('helvetica', 'normal')
  // Large type: it is read from the stage in bad light.
  doc.setFontSize(15)
  let y = 36
  for (const line of doc.splitTextToSize(text, 178) as string[]) {
    if (y > 282) {
      doc.addPage()
      y = 20
    }
    doc.text(line, 16, y)
    y += 7.5
  }
  doc.save(`${eventTitle}-tack.pdf`)
}

// The names for the host to thank, ready to adjust before printing. Edits are not saved.
export const ThankYouModal = ({ eventTitle, names, onClose }: ThankYouModalProps) => {
  const { t, language } = useLanguage()
  const [isSv, setIsSv] = useState(language === 'sv')
  const [text, setText] = useState(() => thankYouText(names, language === 'sv'))

  const switchLanguage = () => {
    setIsSv(!isSv)
    setText(thankYouText(names, !isSv))
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="velvet-surface border border-accent/30 rounded-lg w-full max-w-lg p-5 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <h4 className="font-decorative text-lg text-accent text-center">
          {t('Tacklista till värden', "The host's thank-you list")}
        </h4>
        <TextArea size="sm" rows={16} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="text-xs text-foreground/50">
          {t(
            'Ändra fritt före utskrift. Ändringarna sparas inte. Språkbytet börjar om listan.',
            'Edit freely before printing. Changes are not saved. Switching language restarts the list.'
          )}
        </p>
        <div className="flex justify-between gap-2">
          <Button
            variant="outline"
            type="button"
            onClick={switchLanguage}
            className="text-xs py-2 px-4"
          >
            {isSv ? 'English' : 'Svenska'}
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" type="button" onClick={onClose} className="text-xs py-2 px-4">
              {t('Stäng', 'Close')}
            </Button>
            <Button
              variant="gold"
              type="button"
              onClick={() => downloadPdf(isSv ? 'Tack!' : 'Thank you!', eventTitle, text)}
              className="text-xs py-2 px-4"
            >
              PDF
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
