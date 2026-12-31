import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { deleteFromCloudinary, uploadToCloudinary } from '@/services/cloudinaryService'
import { compressImage } from '@/lib/utils'
import { DEFAULT_CATEGORIES, type Contestant, type CostumeCategory } from '@/lib/costume'

// The costume tables aren't in the generated types until docs/costume-competition.sql has been run
const db = supabase as unknown as SupabaseClient

export interface CostumeData {
  contestants: Contestant[]
  categories: CostumeCategory[]
}

export const getCostumeData = async (eventId: string): Promise<CostumeData> => {
  const readCategories = () =>
    db
      .from('costume_categories')
      .select('*')
      .eq('event_id', eventId)
      .order('sort_order')
      .order('created_at')
  const [contestants, categories] = await Promise.all([
    db.from('costume_contestants').select('*').eq('event_id', eventId).order('number'),
    readCategories(),
  ])
  if (contestants.error) throw contestants.error
  if (categories.error) throw categories.error
  let rows = categories.data as CostumeCategory[]
  if (rows.length === 0) {
    const { error } = await db.from('costume_categories').upsert(
      DEFAULT_CATEGORIES.map((name, sort_order) => ({ event_id: eventId, name, sort_order })),
      { onConflict: 'event_id,name', ignoreDuplicates: true }
    )
    if (error) throw error
    const seeded = await readCategories()
    if (seeded.error) throw seeded.error
    rows = seeded.data as CostumeCategory[]
  }
  return { contestants: contestants.data as Contestant[], categories: rows }
}

export const addContestant = async (input: {
  event_id: string
  number: number
  name: string
  comment: string | null
}): Promise<Contestant> => {
  const { data, error } = await db.from('costume_contestants').insert(input).select('*').single()
  if (error) throw error
  return data as Contestant
}

export const updateContestant = async (id: string, patch: Partial<Contestant>): Promise<void> => {
  const { error } = await db.from('costume_contestants').update(patch).eq('id', id)
  if (error) throw error
}

export const setContestantPhoto = async (contestant: Contestant, file: File): Promise<void> => {
  const publicId = await uploadToCloudinary(await compressImage(file), 'costume', ['costume'])
  await updateContestant(contestant.id, { photo_public_id: publicId })
  if (contestant.photo_public_id) await deleteFromCloudinary(contestant.photo_public_id)
}

// The photo goes first, so a failure never leaves a photo that nothing points to
export const removePhoto = async (contestant: Contestant): Promise<void> => {
  if (!contestant.photo_public_id) return
  await deleteFromCloudinary(contestant.photo_public_id)
  await updateContestant(contestant.id, { photo_public_id: null })
}

export const deleteContestant = async (contestant: Contestant): Promise<void> => {
  await removePhoto(contestant)
  const { error } = await db.from('costume_contestants').delete().eq('id', contestant.id)
  if (error) throw error
}

export const addCategory = async (
  eventId: string,
  name: string,
  sortOrder: number
): Promise<void> => {
  const { error } = await db
    .from('costume_categories')
    .insert({ event_id: eventId, name, sort_order: sortOrder })
  if (error) throw error
}

export const updateCategory = async (
  id: string,
  patch: Partial<Pick<CostumeCategory, 'name' | 'slots'>>
): Promise<void> => {
  const { error } = await db.from('costume_categories').update(patch).eq('id', id)
  if (error) throw error
}

export const deleteCategory = async (id: string): Promise<void> => {
  const { error } = await db.from('costume_categories').delete().eq('id', id)
  if (error) throw error
}
