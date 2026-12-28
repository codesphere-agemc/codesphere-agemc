import './polyfills.js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.css'
import './index.css'
import './css/shared.css'
import './css/ButtonFx.css'
import './css/winter.css'
import './css/WinterTheme.css'
import './css/WinterHero.css'
import App from './App.jsx'
import { isApp } from './lib/platform'
import { beforeSend } from './lib/webAnalytics'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    {/* Website only: Vercel's script isn't part of the Android app. */}
    {!isApp() && <Analytics beforeSend={beforeSend} />}
  </StrictMode>,
)
