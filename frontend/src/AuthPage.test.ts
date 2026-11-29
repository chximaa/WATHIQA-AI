import { describe, expect, it } from 'vitest'
import { validate } from './AuthPage'

const empty = { name: '', email: '', password: '', confirm: '' }

describe('auth form validation', () => {
  it('requires name, email, strong password and a matching confirmation on sign up', () => {
    expect(Object.keys(validate('signup', empty)).sort()).toEqual(['email', 'name', 'password'])
    expect(
      validate('signup', {
        name: 'Layla',
        email: 'l@example.com',
        password: 'longenough',
        confirm: 'different',
      }),
    ).toEqual({ confirm: 'Passwords do not match.' })
    expect(
      validate('signup', {
        name: 'Layla',
        email: 'l@example.com',
        password: 'longenough',
        confirm: 'longenough',
      }),
    ).toEqual({})
  })

  it('only needs a valid email and a password to log in', () => {
    expect(Object.keys(validate('login', empty)).sort()).toEqual(['email', 'password'])
    expect(validate('login', { ...empty, email: 'a@b.co', password: 'x' })).toEqual({})
  })
})
