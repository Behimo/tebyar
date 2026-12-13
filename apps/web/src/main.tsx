import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { MotionConfig } from 'motion/react'
import { AuthProvider } from './auth'
import { ToastProvider } from './ui'
import App from './App'
import './tebmoon.css'

const savedTheme = localStorage.getItem('tebmoon_theme')
document.documentElement.dataset.theme = savedTheme === 'dark' ? 'dark' : 'light'

window.addEventListener('pointerdown', () => {
  delete document.documentElement.dataset.kb
}, { passive: true })

window.addEventListener('keydown', (event) => {
  if (event.key === 'Tab' || event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const tag = (event.target as HTMLElement | null)?.tagName
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      document.documentElement.dataset.kb = '1'
    }
  }
}, { passive: true })

if (Capacitor.isNativePlatform()) {
  void import('@capacitor/push-notifications').then(async ({ PushNotifications }) => {
    const permission = await PushNotifications.requestPermissions()
    if (permission.receive !== 'granted') return
    await PushNotifications.register()
    await PushNotifications.addListener('registration', (token) => {
      const auth = localStorage.getItem('tebmoon_token')
      if (!auth) return
      const base = import.meta.env.VITE_API_URL || 'http://10.0.2.2:8000'
      void fetch(`${base}/api/v1/devices`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth}`,
        },
        body: JSON.stringify({ token: token.value, platform: 'android' }),
      })
    })
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  </StrictMode>,
)
