import { createContext } from 'react'

export type ThemeContextValue = {
  theme: 'dark' | 'light'
  toggleTheme: () => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)
