import { describe, expect, it, vi } from 'vitest'
import { expiryState, filterVacancies, progressOf , audienceOf } from './seafarer.js'

// Only the pure helpers are tested, so no database client is started.
vi.mock('./supabase.js', () => ({ supabase: null }))

describe('expiryState', () => {
  const now = new Date(2026, 0, 1)
  it('flags expired and soon-to-expire documents', () => {
    expect(expiryState('2025-12-31', now).label).toBe('Expired')
    expect(expiryState('2026-01-02', now).label).toBe('Expires in 1 day')
    expect(expiryState('2027-01-01', now).label).toBe('')
    expect(expiryState(null, now)).toBeNull()
  })
})

describe('filterVacancies', () => {
  const list = [{ job_title: 'Fitter', department: 'Engine', rank: 'Fitter', vessel_type: 'Container' }, { job_title: 'Deck crew', department: 'Deck', location: 'Goa' }]
  it('filters by rank, vessel type and text', () => {
    expect(filterVacancies(list, {})).toHaveLength(2)
    expect(filterVacancies(list, { rank: 'Fitter', vessel: 'Container' })).toHaveLength(1)
    expect(filterVacancies(list, { text: 'goa' })[0].job_title).toBe('Deck crew')
  })
})

describe('progressOf', () => {
  it('has no tracker for rejected or held applications', () => {
    expect(progressOf('Shortlisted').current).toBe(3)
    expect(progressOf('Rejected')).toBeNull()
    expect(progressOf('On Hold')).toBeNull()
  })
})

it('works out who a vacancy is open to', () => {
  expect(audienceOf({ open_to: 'VLC', rank: 'GP Rating' })).toBe('VLC')
  expect(audienceOf({ job_title: 'GP Rating Trainee' })).toBe('GP Rating')
  expect(audienceOf({ job_title: 'Open CDC Deck Hand' })).toBe('Open CDC')
  expect(audienceOf({ job_title: 'Trainee OS' })).toBeNull()
})
