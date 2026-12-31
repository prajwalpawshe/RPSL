import { useEffect, useState } from 'react'
import { Close, Logo, Menu } from './icons.jsx'
import './Navbar.css'

const links = [
  { label: 'Home', route: 'home', href: '#/home' },
  { label: 'Current Vacancies', route: 'services', href: '#/services' },
  { label: 'GP Rating', route: 'network', href: '#/network' },
  { label: 'Open CDC', route: 'about', href: '#/about' },
  { label: 'Our Vessels', route: 'fleet', href: '#/fleet' },
]

export default function Navbar({ page }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  return (
    <header className="nav">
      <a className="nav__brand" href="#/home">
        <Logo className="nav__logo" />
        <span>RPSL</span>
      </a>

      <nav className="nav__pill" aria-label="Primary">
        <ul>
          {links.map((link) => (
            <li key={link.label}>
              <a
                className={page === link.route || (link.route === 'services' && page.startsWith('vacancies')) ? 'is-active' : ''}
                href={link.href}
                aria-current={page === link.route || (link.route === 'services' && page.startsWith('vacancies')) ? 'page' : undefined}
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="nav__actions">
        <a className="nav__login" href="#/login">Candidate Login</a>
        <a className="nav__login" href="#/employee/login">Staff Login</a>
        <a className="btn btn--light nav__cta" href="#/vacancies">View Vacancies</a>
        <button
          className="nav__burger"
          type="button"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <Close /> : <Menu />}
        </button>
      </div>

      {open && (
        <div className="nav__sheet">
          <ul>
            {links.map((link) => (
              <li key={link.label}>
                <a
                  className={page === link.route || (link.route === 'services' && page.startsWith('vacancies')) ? 'is-active' : ''}
                  href={link.href}
                  aria-current={page === link.route || (link.route === 'services' && page.startsWith('vacancies')) ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <a className="btn btn--flame nav__sheet-cta" href="#/vacancies" onClick={() => setOpen(false)}>
            View Vacancies
          </a>
          <a className="nav__sheet-login" href="#/login" onClick={() => setOpen(false)}>Candidate Login</a>
          <a className="nav__sheet-login" href="#/employee/login" onClick={() => setOpen(false)}>Staff Login</a>
        </div>
      )}
    </header>
  )
}
