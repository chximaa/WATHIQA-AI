import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { firebase } from './firebase'

export function useAccount() {
  const [account, setAccount] = useState<{ loading: boolean; user: User | null; error: string }>({
    loading: Boolean(firebase),
    user: null,
    error: '',
  })
  useEffect(() => {
    if (!firebase) return
    return onAuthStateChanged(
      firebase.auth,
      (user) => setAccount({ loading: false, user, error: '' }),
      () => setAccount({ loading: false, user: null, error: 'Unable to read your Firebase session.' }),
    )
  }, [])
  return account
}
