import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import '@fontsource-variable/overpass/wght.css'
import '@fontsource-variable/overpass-mono/wght.css'
import './styles/base.css'
import './styles/shell.css'
import './styles/home.css'
import './styles/map.css'
import './styles/visual.css'
import './styles/play.css'
import './styles/course.css'
import './styles/arcade.css'
import App from './App.jsx'
import { startAccount } from './game/account.js'

startAccount()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
      {import.meta.env.ON_VERCEL && <Analytics />}
    </BrowserRouter>
  </StrictMode>,
)
