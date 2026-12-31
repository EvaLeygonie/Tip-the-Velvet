import { TextInput } from '@/components/ui/Field'

interface DateTimeFieldsProps {
  // 'YYYY-MM-DDTHH:mm' (local time), or empty
  value: string | null | undefined
  onDateChange: (date: string) => void
  onTimeChange: (time: string) => void
}

// A date picker and a separate time field instead of one native datetime-local input, whose
// popup forces a time (defaulting to "now") while you are still just choosing the date.
export const DateTimeFields = ({ value, onDateChange, onTimeChange }: DateTimeFieldsProps) => {
  const date = value?.slice(0, 10) ?? ''
  const time = value?.slice(11, 16) ?? ''
  return (
    <div className="flex items-center gap-2 h-11 px-3 rounded border border-accent/20 bg-black/40 sm:h-auto sm:p-0 sm:border-0 sm:bg-transparent sm:justify-end">
      <TextInput
        variant="bare"
        type="date"
        value={date}
        onChange={(e) => onDateChange(e.target.value)}
        className="!flex !h-6 !min-h-0 !w-[7.25rem] items-center !max-w-none shrink-0 !border-none !bg-transparent !p-0 !text-left text-xs [color-scheme:dark]"
      />
      <TextInput
        variant="bare"
        type="time"
        value={time}
        disabled={!date}
        onChange={(e) => onTimeChange(e.target.value)}
        className="!h-6 !w-[3.75rem] !max-w-none shrink-0 !border-none !bg-transparent !p-0 [&::-webkit-calendar-picker-indicator]:hidden !text-left text-xs [color-scheme:dark]"
      />
    </div>
  )
}
