import { createContext } from 'react'
import type { User } from 'firebase/auth'
import type { UserRole } from '../types/domain'

export interface AuthContextValue {
  user: User | null
  role: UserRole
  loading: boolean
  configured: boolean
  authError: string
}

export const AuthContext = createContext<AuthContextValue | null>(null)
