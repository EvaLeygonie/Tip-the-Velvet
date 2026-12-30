import { supabase } from '@/lib/supabase'
import type { ShowNightEvent } from '@/lib/showNight'

export const getShowNightEvents = async (today: string): Promise<ShowNightEvent[]> => {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, event_start, venue:venues(door_code)')
    .gte('event_start', today)
  if (error) throw error
  return data.map(({ venue, ...event }) => ({ ...event, door_code: venue?.door_code ?? null }))
}
