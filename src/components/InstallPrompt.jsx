import { useEffect, useState } from 'react'
import { Close } from './icons.jsx'
import { isStandalone, manualInstallHint, promptInstall, subscribeInstallPrompt, wasInstalled } from '../lib/installPrompt.js'
import './InstallPrompt.css'

// Closing the popup hides it for this browser tab only, so it returns on the
// next visit.
const DISMISSED_KEY = 'rpsl-install-dismissed'

export default function InstallPrompt() {
  const [installEvent, setInstallEvent] = useState(null)
  const [hint, setHint] = useState('')
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISSED_KEY) === '1')

  useEffect(() => subscribeInstallPrompt(setInstallEvent), [])

  useEffect(() => {
    if (installEvent || isStandalone() || wasInstalled()) return undefined
    // Give the browser a moment to offer its own install event first.
    const timer = window.setTimeout(() => setHint(manualInstallHint()), 3000)
    return () => window.clearTimeout(timer)
  }, [installEvent])

  if (dismissed || isStandalone() || (!installEvent && (!hint || wasInstalled()))) return null

  function dismiss() {
    sessionStorage.setItem(DISMISSED_KEY, '1')
    setDismissed(true)
  }

  return (
    <aside className="install-prompt" aria-label="Install the RPSL app">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="44" height="44" />
      <div>
        <strong>Install RPSL — Maritime Careers</strong>
        <span>{installEvent ? window.location.host : hint}</span>
      </div>
      {installEvent && <button type="button" className="install-prompt__install" onClick={() => promptInstall().catch(dismiss)}>Install</button>}
      <button type="button" className="install-prompt__close" onClick={dismiss} aria-label="Close"><Close /></button>
    </aside>
  )
}
