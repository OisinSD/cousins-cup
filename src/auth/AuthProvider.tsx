import {
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  type User,
} from 'firebase/auth'
import { getIdTokenResult } from 'firebase/auth'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { UserRole } from '../types/domain'
import { getAuthErrorMessage } from '../utils/authErrors'
import { firebaseAuth } from '../firebase/auth'
import { firebaseConfigured } from '../firebase/config'
import { AuthContext, type AuthContextValue } from './authContext'

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null)
  const [role, setRole] = useState<UserRole>('player')
  const [loading, setLoading] = useState(firebaseAuth !== null)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    const auth = firebaseAuth
    if (!auth) return

    let active = true
    let unsubscribe: (() => void) | undefined

    const subscribeToAuth = () => {
      if (!active) return
      unsubscribe = onAuthStateChanged(auth, (nextUser) => {
        setUser(nextUser)
        setAuthError('')
        if (!nextUser) {
          setRole('player')
          setLoading(false)
          return
        }

        setLoading(true)
        void getIdTokenResult(nextUser)
          .then((token) => {
            if (!active) return
            setRole(token.claims.admin === true ? 'admin' : 'player')
          })
          .catch((error: unknown) => {
            if (!active) return
            setRole('player')
            setAuthError(getAuthErrorMessage(error))
          })
          .finally(() => {
            if (active) setLoading(false)
          })
      })
    }

    void setPersistence(auth, browserLocalPersistence)
      .then(() => {
        subscribeToAuth()
      })
      .catch((error: unknown) => {
        if (!active) return
        setAuthError(getAuthErrorMessage(error))
        subscribeToAuth()
      })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      role,
      loading,
      configured: firebaseConfigured,
      authError,
    }),
    [user, role, loading, authError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
