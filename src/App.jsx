import { lazy, Suspense, useEffect, useState } from 'react'
import Navbar from './components/Navbar.jsx'
import Hero from './components/Hero.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import InstallPrompt from './components/InstallPrompt.jsx'
import ShipLoader from './components/loader/ShipLoader.jsx'
import DemoBar from './components/DemoAccess.jsx'

// Portals load on demand so the public site stays fast for visitors.
const AuthPanel = lazy(() => import('./components/PortalAuth.jsx'))
const EmployeePortal = lazy(() => import('./components/EmployeePortal.jsx'))
const EmployeeAdminPortal = lazy(() => import('./components/EmployeeAdminPortal.jsx'))
const VacancyBoard = lazy(() => import('./components/VacancyBoard.jsx'))
const RPSLChatbot = lazy(() => import('./components/RPSLChatbot.jsx'))

function PageLoading() {
  return <ShipLoader full />
}

const validPages = ['home', 'services', 'vacancies', 'network', 'about', 'fleet', 'login']

// HR portal sections, served at #/admin/<section>. The recruitment dashboard
// itself stays at #/login.
const hrAdminPages = ['admin/hr', 'admin/employees', 'admin/attendance', 'admin/leaves', 'admin/corrections', 'admin/payroll', 'admin/announcements', 'admin/holidays', 'admin/settings', 'admin/reports']
const employeePages = ['employee/login', 'employee/hr-login', 'employee/set-password', 'employee/dashboard', 'employee/attendance', 'employee/leave', 'employee/corrections', 'employee/work', 'employee/profile']

function getPage() {
  const params = new URLSearchParams(window.location.search)
  const hash = window.location.hash.toLowerCase()
  // Invitation links land on ?invite=1 with the Supabase tokens in the hash.
  if (params.has('invite') || hash.includes('type=invite')) return 'employee/set-password'
  if (params.has('reset') || hash.includes('type=recovery')) return 'login'
  // Email confirmation links come back with the result in the hash.
  if (hash.includes('type=signup') || hash.includes('error_code=')) return 'login'
  const route = window.location.hash.replace(/^#\/?/, '').toLowerCase()
  if (route.startsWith('employee/work/')) return 'employee/work'
  if (route.startsWith('employee/')) return employeePages.includes(route) ? route : 'employee/login'
  if (hrAdminPages.includes(route)) return route
  if (['vacancies/gp-rating', 'vacancies/open-cdc', 'vacancies/vlc'].includes(route)) return route
  // Dashboard sections, such as #/login/vacancies.
  if (route.startsWith('login/')) return 'login'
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
      vacancies: 'RPSL Vacancies — All Open Shipboard Roles',
      'vacancies/gp-rating': 'RPSL — GP Rating Vacancies',
      'vacancies/open-cdc': 'RPSL — Open CDC Vacancies',
      'vacancies/vlc': 'RPSL — VLC Vacancies',
      network: 'RPSL Careers — GP Rating',
      about: 'RPSL Careers — Open CDC Candidates',
      fleet: 'RPSL — Our Managed Vessels',
      login: 'RPSL Portal — Secure Sign In',
      'employee/login': 'RPSL Staff — Sign In',
      'employee/hr-login': 'RPSL Staff — Sign In',
      'employee/set-password': 'RPSL Employee — Set Password',
      'employee/dashboard': 'RPSL Employee — Dashboard',
      'employee/attendance': 'RPSL Employee — Attendance',
      'employee/leave': 'RPSL Employee — Leave',
      'employee/corrections': 'RPSL Employee — Attendance Corrections',
      'employee/profile': 'RPSL Employee — Profile',
      'admin/corrections': 'RPSL HR — Correction Requests',
      'admin/announcements': 'RPSL HR — Announcements',
      'admin/hr': 'RPSL HR — Overview',
      'admin/employees': 'RPSL HR — Employees',
      'admin/attendance': 'RPSL HR — Attendance',
      'admin/leaves': 'RPSL HR — Leave Requests',
      'admin/payroll': 'RPSL HR — Payroll',
      'admin/holidays': 'RPSL HR — Holidays',
      'admin/settings': 'RPSL HR — Office Settings',
      'admin/reports': 'RPSL HR — Payroll',
    }
    document.title = titles[page] || titles.home
  }, [page])

  const isEmployeeRoute = page.startsWith('employee/')
  const isEmployeeAdminRoute = hrAdminPages.includes(page)

  // One key per portal, so switching tabs inside a portal keeps it on screen
  // instead of rebuilding it and checking the session again.
  const isVacancyRoute = page.split('/')[0] === 'vacancies'
  const view = isEmployeeAdminRoute
    ? 'hr'
    : isEmployeeRoute && !['employee/login', 'employee/hr-login', 'employee/set-password'].includes(page)
      ? 'employee'
      : isVacancyRoute ? 'vacancies' : page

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
      <InstallPrompt />
      <DemoBar page={page} />
      <Navbar page={page} />
      <main id="main" tabIndex="-1">
        <ErrorBoundary key={view} resetKey={page}>
          <Suspense fallback={<PageLoading />}>
            {page === 'login'
              ? <AuthPanel />
              : isVacancyRoute
                ? <VacancyBoard key={page} audience={page.split('/')[1]} />
              : isEmployeeRoute
                ? <EmployeePortal route={page} />
                : isEmployeeAdminRoute
                  ? <EmployeeAdminPortal route={page} />
                  : <Hero page={page} />}
          </Suspense>
        </ErrorBoundary>
      </main>
      {!isEmployeeRoute && !isEmployeeAdminRoute && page !== 'login' && (
        <ErrorBoundary>
          <Suspense fallback={null}>
            <RPSLChatbot />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  )
}
