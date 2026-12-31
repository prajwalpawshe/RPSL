import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import './styles/glass.css'
import './styles/polish.css'
import './styles/fonts.css'
import './styles/glow.css'
import './lib/installPrompt.js'
import App from './App.jsx'
import { watchResponsiveTables } from './lib/responsiveTables.js'
import { watchAppHeight } from './lib/appHeight.js'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

watchAppHeight()
watchResponsiveTables()
