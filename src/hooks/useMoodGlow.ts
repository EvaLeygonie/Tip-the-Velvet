import type React from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

// The glow colour of the next upcoming published event, the one at the top of the Events page.
// Once its date has passed the next one takes over, and so on. Pages use it to carry the mood of
// the upcoming show.
// The show day itself still counts as upcoming
const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

export const useMoodGlow = (): React.CSSProperties => {
  const { data } = useQuery({
    queryKey: ['mood-glow'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('glow_color')
        .eq('status', 'published')
        .gte('event_start', startOfToday())
        .order('event_start', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data?.glow_color ?? null
    },
    staleTime: 10 * 60 * 1000,
    retry: false,
  })

  return (data ? { '--glow-color': data } : {}) as React.CSSProperties
}
