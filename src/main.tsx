import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { initializeAnalytics } from './firebase/analytics'
import './index.css'
import App from './App'

void initializeAnalytics().catch((error: unknown) => {
  console.error('[Cousins Cup] Firebase Analytics could not be initialized.', error)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
