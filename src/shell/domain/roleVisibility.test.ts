import { describe, it, expect } from 'vitest'
import { isAllowed } from './roleVisibility'

describe('isAllowed', () => {
  it('shows an element without a required role to everyone', () => {
    expect(isAllowed(null, 'admin')).toBe(true)
    expect(isAllowed(null, 'staff')).toBe(true)
  })

  it('shows an admin-only element to admins only', () => {
    expect(isAllowed('admin', 'admin')).toBe(true)
    expect(isAllowed('admin', 'staff')).toBe(false)
  })

  it('shows a staff element to staff and to admins (an admin can do what staff does)', () => {
    expect(isAllowed('staff', 'staff')).toBe(true)
    expect(isAllowed('staff', 'admin')).toBe(true)
  })

  it('hides an element that requires an unknown role (deny by default)', () => {
    expect(isAllowed('', 'admin')).toBe(false)
    expect(isAllowed('superuser', 'admin')).toBe(false)
  })
})
