import { createContext } from 'react'
import type { User } from 'firebase/auth'

export interface AccountState {
  loading: boolean
  user: User | null
  error: string
  /** Re-reads the signed-in profile, for example after the display name changes. */
  refresh: () => void
}

export const AuthContext = createContext<AccountState | null>(null)
