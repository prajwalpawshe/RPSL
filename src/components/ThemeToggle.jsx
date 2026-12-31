import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import './ThemeToggle.css'

// Day is the light glossy look (glow.css). Night switches that file off, which
// leaves the navy glass look. The choice is remembered on this device.
const KEY = 'rpsl-theme'

function savedTheme() {
  try { return localStorage.getItem(KEY) === 'night' ? 'night' : 'day' } catch { return 'day' }
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState(savedTheme)
  const night = theme === 'night'

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem(KEY, theme) } catch { /* private browsing */ }
  }, [theme])

  return (
    <button type="button" role="switch" aria-checked={night} aria-label="Night theme" title={night ? 'Switch to day theme' : 'Switch to night theme'} className="theme-toggle" onClick={() => setTheme(night ? 'day' : 'night')}>
      <Sun aria-hidden="true" />
      <Moon aria-hidden="true" />
      <i aria-hidden="true" />
    </button>
  )
}
