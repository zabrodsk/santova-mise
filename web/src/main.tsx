import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import 'mapbox-gl/dist/mapbox-gl.css'
import './design/tokens.css'
import './design/components.css'
import './app.css'
import App from './App.tsx'
import { lang } from './i18n'

document.documentElement.lang = lang

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
