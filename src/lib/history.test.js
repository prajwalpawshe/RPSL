import { describe, expect, it } from 'vitest'
import { sectionFromHash, slugOf } from './history.js'

describe('dashboard section addresses', () => {
  const items = ['Dashboard', 'Selfie / Photo Gallery', 'Admin & Employee Management']
  it('turns names into address parts', () => {
    expect(slugOf('Selfie / Photo Gallery')).toBe('selfie-photo-gallery')
  })
  it('reads the section from the address, falling back to the first', () => {
    expect(sectionFromHash('#/login/admin-employee-management', items, 'login')).toBe('Admin & Employee Management')
    expect(sectionFromHash('#/login', items, 'login')).toBe('Dashboard')
    expect(sectionFromHash('#/login/unknown', items, 'login')).toBe('Dashboard')
  })
})
