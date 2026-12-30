// Chrome fires `beforeinstallprompt` once per page load, often before React has
// mounted, so it is captured here as soon as the app's scripts run.
// Calling preventDefault() swaps Chrome's own banner for ours (InstallPrompt).

let deferredEvent = null
const listeners = new Set()
const INSTALLED_KEY = 'rpsl-app-installed'

function notify() {
  listeners.forEach((listener) => listener(deferredEvent))
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredEvent = event
    // The browser only offers installation when the app is not installed.
    localStorage.removeItem(INSTALLED_KEY)
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredEvent = null
    localStorage.setItem(INSTALLED_KEY, '1')
    notify()
  })
}

export function subscribeInstallPrompt(listener) {
  listeners.add(listener)
  listener(deferredEvent)
  return () => listeners.delete(listener)
}

export async function promptInstall() {
  const event = deferredEvent
  if (!event) return 'unavailable'
  await event.prompt()
  const { outcome } = await event.userChoice
  // An install event can only be used once.
  deferredEvent = null
  notify()
  return outcome
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
}

export function wasInstalled() {
  return localStorage.getItem(INSTALLED_KEY) === '1'
}

// Phones where the browser may give no install event: how to install by hand.
export function manualInstallHint(userAgent = window.navigator.userAgent) {
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'Tap the Share button, then “Add to Home Screen”.'
  if (/android/i.test(userAgent)) return 'Open the browser menu (⋮), then tap “Add to Home screen” or “Install app”.'
  return ''
}
