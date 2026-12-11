import Navbar from './components/Navbar.jsx'
import Hero from './components/Hero.jsx'
import AuthPanel from './components/PortalAuth.jsx'
import EmployeePortal from './components/EmployeePortal.jsx'
import EmployeeAdminPortal from './components/EmployeeAdminPortal.jsx'
import { useEffect, useState } from 'react'

const validPages = ['home', 'services', 'network', 'about', 'fleet', 'login']

function getPage() {
  const hash = window.location.hash.toLowerCase()
  if (new URLSearchParams(window.location.search).has('reset') || hash.includes('type=recovery')) return 'login'
  const route = window.location.hash.replace(/^#\/?/, '')
  if (route.startsWith('employee/') || route.startsWith('admin/employees') || route.startsWith('admin/attendance') || route.startsWith('admin/leaves') || route.startsWith('admin/holidays') || route.startsWith('admin/reports')) return route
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
      'employee/login': 'RPSL Employee — Sign In',
      'employee/dashboard': 'RPSL Employee — Dashboard',
      'employee/attendance': 'RPSL Employee — Attendance',
      'employee/leave': 'RPSL Employee — Leave',
      'employee/profile': 'RPSL Employee — Profile',
      'admin/employees': 'RPSL Admin — Employee Management',
      'admin/attendance': 'RPSL Admin — Attendance',
      'admin/leaves': 'RPSL Admin — Leave Requests',
      'admin/holidays': 'RPSL Admin — Holidays',
      'admin/reports': 'RPSL Admin — Reports',
    }
    document.title = titles[page]
  }, [page])

  const isEmployeeRoute = page.startsWith('employee/')
  const isEmployeeAdminRoute = page.startsWith('admin/employees')
    || page.startsWith('admin/attendance')
    || page.startsWith('admin/leaves')
    || page.startsWith('admin/holidays')
    || page.startsWith('admin/reports')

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
        {page === 'login'
          ? <AuthPanel />
          : isEmployeeRoute
            ? <EmployeePortal route={page} />
            : isEmployeeAdminRoute
              ? <EmployeeAdminPortal route={page} />
              : <Hero page={page} />}
      </main>
    </>
  )
}
