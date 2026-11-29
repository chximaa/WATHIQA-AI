import { useContext } from 'react'
import { AuthContext } from './authContext'

export function useAccount() {
  const account = useContext(AuthContext)
  if (!account) throw new Error('useAccount must be used inside AuthProvider.')
  return account
}

/** The name shown in the greeting: the profile name, else the email's local part. */
export function displayName(user: { displayName: string | null; email: string | null }) {
  const name = user.displayName?.trim()
  if (name) return name
  const local = user.email
    ?.split('@')[0]
    ?.replace(/[._-]+/g, ' ')
    .trim()
  return local ? local.replace(/\b\p{L}/gu, (letter) => letter.toUpperCase()) : 'there'
}
