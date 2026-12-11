import Navbar from './components/Navbar.jsx'
import Hero from './components/Hero.jsx'
import AuthPanel from './components/PortalAuth.jsx'
import { useEffect, useState } from 'react'

const validPages = ['home', 'services', 'network', 'about', 'fleet', 'login']

function getPage() {
  const hash = window.location.hash.toLowerCase()
  if (new URLSearchParams(window.location.search).has('reset') || hash.includes('type=recovery')) return 'login'
  const route = window.location.hash.replace(/^#\/?/, '')
  return validPages.includes(route) ? route : 'home'
}

export default function App() {
  const [page, setPage] = useState(getPage)

  useEffect(() => {
    const handleRouteChange = () => {
      setPage(getPage())
      window.scrollTo({ top: 0, behavior: 'instant' })
    }

    window.addEventListener('hashchange', handleRouteChange)
    return () => window.removeEventListener('hashchange', handleRouteChange)
  }, [])

  useEffect(() => {
    const titles = {
      home: 'RPSL — Maritime Careers and Vessel Vacancies',
      services: 'RPSL Vacancies — Current Shipboard Openings',
      network: 'RPSL Careers — GP Rating',
      about: 'RPSL Careers — Open CDC Candidates',
      fleet: 'RPSL — Our Managed Vessels',
      login: 'RPSL Portal — Secure Sign In',
    }
    document.title = titles[page]
  }, [page])

  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <Navbar page={page} />
      <main id="main" tabIndex="-1">
        {page === 'login' ? <AuthPanel /> : <Hero page={page} />}
      </main>
    </>
  )
}
