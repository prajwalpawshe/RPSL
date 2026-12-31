import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import './SidebarDock.css'

// Computer view only: the dashboard menus float as a glass panel that can shrink
// to an icon bar. The shrunk bar names each icon in a
// tooltip.
const KEY = 'rpsl-sidebar'
const SIDEBARS = '.cd-sidebar, .emp-sidebar, .rms-sidebar'
const ITEMS = '.cd-sidebar nav button, .cd-sidebar__footer a, .cd-sidebar__footer button, .emp-nav__group a, .emp-sidebar__signout, .rms-navigation__group button'

function savedMini() {
  try { return localStorage.getItem(KEY) === 'mini' } catch { return false }
}

// The item's words without its icon.
function labelOf(item) {
  return Array.from(item.childNodes)
    .filter((node) => !(node.nodeType === 1 && node.getAttribute('aria-hidden')))
    .map((node) => node.textContent)
    .join('')
    .trim()
}

export default function SidebarDock() {
  const [mini, setMini] = useState(savedMini)
  const [hover, setHover] = useState(null)

  useEffect(() => {
    document.documentElement.dataset.sidebar = mini ? 'mini' : 'full'
    try { localStorage.setItem(KEY, mini ? 'mini' : 'full') } catch { /* private browsing */ }
  }, [mini])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1101px)')
    function track(event) {
      const item = desktop.matches && event.target.closest?.(ITEMS)
      if (!item) {
        // Keep the highlight while the pointer crosses the gaps inside a menu.
        if (!event.target.closest?.(SIDEBARS)) setHover(null)
        return
      }
      const box = item.getBoundingClientRect()
      setHover({ top: box.top + box.height / 2, left: box.right + 16, label: labelOf(item) })
    }
    const clear = () => setHover(null)
    document.addEventListener('pointerover', track)
    document.addEventListener('scroll', clear, true)
    window.addEventListener('hashchange', clear)
    document.documentElement.addEventListener('pointerleave', clear)
    return () => {
      document.removeEventListener('pointerover', track)
      document.removeEventListener('scroll', clear, true)
      window.removeEventListener('hashchange', clear)
      document.documentElement.removeEventListener('pointerleave', clear)
    }
  }, [])

  return (
    <>
      <button type="button" className="dock-toggle" aria-pressed={mini} aria-label={mini ? 'Open the menu' : 'Shrink the menu'} title={mini ? 'Open the menu' : 'Shrink the menu'} onClick={() => { setMini((value) => !value); setHover(null) }}>
        {mini ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
      </button>
      {hover && mini && <span className="dock-tip" aria-hidden="true" style={{ top: hover.top, left: hover.left }}>{hover.label}</span>}
    </>
  )
}
