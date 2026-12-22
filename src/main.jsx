import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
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
