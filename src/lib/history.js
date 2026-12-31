// Makes the browser's Back button work inside a dashboard: each section has its
// own address, and Back closes an open panel before it leaves the page.
import { useEffect, useRef, useSyncExternalStore } from 'react'

export const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function sectionFromHash(hash, items, base) {
  const prefix = `#/${base}/`
  const slug = hash.toLowerCase().startsWith(prefix) ? hash.slice(prefix.length).toLowerCase() : ''
  return items.find((item) => slugOf(item) === slug) || items[0]
}

const subscribe = (notify) => {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

// Like useState for the current section, kept in the address. The first item
// is the dashboard itself, at #/<base>.
export function useHashSection(items, base) {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  const section = sectionFromHash(hash, items, base)

  function setSection(next) {
    if (next === sectionFromHash(window.location.hash, items, base)) return
    const target = next === items[0] ? `#/${base}` : `#/${base}/${slugOf(next)}`
    // Leaving from an open panel replaces the panel's history entry.
    if (window.history.state?.overlay) window.location.replace(target)
    else window.location.hash = target
  }

  return [section, setSection]
}

const openPanels = new Set()
let panels = 0

if (typeof window !== 'undefined') {
  // Skip the entry left behind by a panel that has since gone.
  window.addEventListener('popstate', () => {
    const id = window.history.state?.overlay
    if (id && !openPanels.has(id)) window.history.back()
  })
}

export function useBackClose(open, close) {
  const latest = useRef(close)
  useEffect(() => { latest.current = close })

  useEffect(() => {
    if (!open) return undefined
    panels += 1
    const id = `panel-${Date.now()}-${panels}`
    openPanels.add(id)
    window.history.pushState({ overlay: id }, '')
    const onBack = () => { if (window.history.state?.overlay !== id) latest.current() }
    window.addEventListener('popstate', onBack)
    return () => {
      window.removeEventListener('popstate', onBack)
      openPanels.delete(id)
      if (window.history.state?.overlay === id) window.history.back()
    }
  }, [open])
}
