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
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></svg>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" /></svg>
      <i aria-hidden="true" />
    </button>
  )
}
