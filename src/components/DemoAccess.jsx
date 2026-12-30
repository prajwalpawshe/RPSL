import { useState } from 'react'
import { demoRole, exitDemo, openDemo } from '../lib/demo/mode.js'
import './DemoAccess.css'

const views = [
  ['#/login', 'Recruitment', 'admin'],
  ['#/admin/hr', 'HR', 'admin'],
  ['#/employee/dashboard', 'Employee', 'admin'],
  ['#/login', 'Candidate', 'candidate'],
]

// Shown on the sign-in pages.
export function DemoLoginButton() {
  return (
    <div className="demo-login">
      <button type="button" onClick={() => openDemo('#/login')}>Demo login: Main Admin</button>
      <span>Review every dashboard with sample data. No password needed.</span>
    </div>
  )
}

// Shown on every page while demo mode is on.
export default function DemoBar({ page }) {
  const [open, setOpen] = useState(false) // phones only
  if (!demoRole) return null
  const isActive = (label) => {
    if (label === 'HR') return page.startsWith('admin/')
    if (label === 'Employee') return page.startsWith('employee/')
    return page === 'login' && (label === 'Candidate') === (demoRole === 'candidate')
  }
  return (
    <nav className={`demo-bar${open ? ' is-open' : ''}`} aria-label="Demo dashboards">
      <button type="button" className="demo-bar__toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>{open ? '✕' : 'Demo ▴'}</button>
      <strong>Demo<span> · sample data</span></strong>
      {views.map(([route, label, role]) => (
        <button type="button" key={label} className={isActive(label) ? 'is-active' : ''} onClick={() => { setOpen(false); openDemo(route, role) }}>{label}</button>
      ))}
      <button type="button" className="demo-bar__exit" onClick={() => exitDemo()}>Exit</button>
    </nav>
  )
}
