import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CastingApplicationRow } from '@/components/admin/CastingApplicationRow'
import { PendingChangeBanner } from '@/components/applications/PendingChangeBanner'
import { acceptBookingChange } from '@/services/applicationService'
import type { CastingApplicationPortalData, CastingApplicationWithActs } from '@/types/types'

vi.mock('heic2any', () => ({ default: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: {} }))
vi.mock('@/services/applicationService', () => ({ acceptBookingChange: vi.fn() }))
vi.mock('@/contexts/LanguageContext', () => ({
  useLanguage: () => ({ language: 'eng', t: (_sv: string, eng: string) => eng }),
}))

const act = (id: string, title: string, selected: boolean) => ({
  id,
  application_id: 'app',
  act_title: title,
  act_description: 'd',
  video_url: null,
  is_selected: selected,
  performer_act_id: null,
  created_at: '2027-01-02',
})

const booked = {
  id: 'app',
  event_id: 'event',
  performer_id: 'performer',
  performer_name: 'Test Artist',
  email: 'test@example.com',
  language: 'eng',
  review_status: 'yes',
  booking_status: 'confirmed',
  access_token: 'token',
  requested_fee: 1500,
  proposed_fee: 1500,
  needs_travel_costs: true,
  travel_cost_amount: 800,
  needs_accommodation: false,
  initial_reply_sent: true,
  lineup_role: 'performer',
  created_at: '2027-01-02',
  casting_application_acts: [act('a', 'Moon', true), act('b', 'Sun', false)],
} as unknown as CastingApplicationWithActs

const onBookingTerms = vi.fn()

const openRow = (application: CastingApplicationWithActs) => {
  render(
    <MemoryRouter>
      <CastingApplicationRow
        application={application}
        eventTitle="Garden"
        onStatusChange={vi.fn()}
        onSaveNotes={vi.fn()}
        onUpdateLogistics={vi.fn()}
        onToggleActSelected={vi.fn()}
        onBookingTerms={onBookingTerms}
        onCancelConfirmedBooking={vi.fn()}
      />
    </MemoryRouter>
  )
  fireEvent.click(screen.getAllByText('Test Artist')[0])
}

const save = () => screen.getByRole('button', { name: /^Save$/ })
const ask = () => screen.getByRole('button', { name: /ask artist to approve/ })
const setNumber = (from: string, to: string) =>
  fireEvent.change(screen.getByDisplayValue(from), { target: { value: to } })

beforeEach(() => onBookingTerms.mockResolvedValue(booked))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('changing a booked artist', () => {
  it('has nothing to save until something changes', () => {
    openRow(booked)
    expect(save()).toBeDisabled()
    expect(ask()).toBeDisabled()
  })

  it('a travel change is saved without asking the artist', async () => {
    openRow(booked)
    setNumber('800', '912')
    expect(save()).toHaveClass('btn-gold')
    expect(ask()).toHaveClass('btn-gold-inactive')
    fireEvent.click(save())
    await waitFor(() => expect(onBookingTerms).toHaveBeenCalledWith('app', 'save', { travel: 912 }))
  })

  it('a fee change highlights asking the artist', async () => {
    openRow(booked)
    setNumber('1500', '2800')
    expect(ask()).toHaveClass('btn-gold')
    expect(save()).toHaveClass('btn-gold-inactive')
    fireEvent.click(ask())
    await waitFor(() =>
      expect(onBookingTerms).toHaveBeenCalledWith('app', 'request', { fee: 2800 })
    )
  })

  it('warns when a booked act is removed', () => {
    openRow(booked)
    const [moon] = screen.getAllByTitle('Select act for the offer')
    expect(screen.queryByText(/booked act is being removed/)).toBeNull()
    fireEvent.click(moon)
    expect(screen.getByText(/booked act is being removed/)).toBeInTheDocument()
  })

  it('a waiting change can be marked as agreed', async () => {
    openRow({ ...booked, pending_terms: { fee: 2800, requested_at: '2027-01-03' } })
    expect(screen.getByText('Change waiting')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mark as agreed' }))
    await waitFor(() => expect(onBookingTerms).toHaveBeenCalledWith('app', 'agree', undefined))
  })
})

describe('the artist accepting', () => {
  it('shows old and new and accepts the version on screen', async () => {
    const onAccepted = vi.fn()
    const application = {
      ...booked,
      pending_terms: { fee: 2800, requested_at: 'v1' },
      acts: booked.casting_application_acts,
    } as unknown as CastingApplicationPortalData
    render(<PendingChangeBanner application={application} onAccepted={onAccepted} />)
    expect(screen.getByText('1500 SEK')).toBeInTheDocument()
    expect(screen.getByText('2800 SEK')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Accept the change' }))
    await waitFor(() => expect(onAccepted).toHaveBeenCalled())
    expect(acceptBookingChange).toHaveBeenCalledWith('app', 'token', 'v1')
  })
})
