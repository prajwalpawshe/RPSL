import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import { canManageEmployees, isActiveEmployee, loadAccess, RECRUITMENT_STAFF_ROLES } from '../lib/employeeAccess.js'
import { errorMessage } from '../lib/attendance.js'
import { Loading } from './attendance/AttendanceUI.jsx'
import HRWorkspace, { HR_SECTIONS } from './hr/HRWorkspace.jsx'
import NotificationBell from './attendance/NotificationBell.jsx'
import BottomTabs, { TabIcon } from './BottomTabs.jsx'
import './EmployeePortal.css'
import Accent from './Accent.jsx'
import { Logo } from './icons.jsx'
import { useBackClose } from '../lib/history.js'

const icons = { overview: 'overview', employees: 'people', attendance: 'attendance', leaves: 'leave', corrections: 'fix', announcements: 'announcements', payroll: 'payroll', holidays: 'holidays', settings: 'settings' }

// #/admin/hr is the overview; every other section is #/admin/<key>.
// #/admin/reports is the old name for payroll.
function sectionFromRoute(route) {
  const key = route.replace(/^admin\//, '')
  if (key === 'hr') return 'overview'
  if (key === 'reports') return 'payroll'
  return HR_SECTIONS.some(([section]) => section === key) ? key : 'overview'
}

function hrHref(section) {
  return section === 'overview' ? '#/admin/hr' : `#/admin/${section}`
}

// Standalone HR portal. Signed in through the HR tab on the employee login page.
export default function EmployeeAdminPortal({ route }) {
  const [state, setState] = useState({ status: isSupabaseConfigured ? 'loading' : 'unconfigured' })
  const [menuOpen, setMenuOpen] = useState(false)
  useBackClose(menuOpen, () => setMenuOpen(false))
  const section = sectionFromRoute(route)

  useEffect(() => {
    const navigation = document.querySelector('.nav')
    navigation?.classList.add('nav--hidden')
    return () => navigation?.classList.remove('nav--hidden')
  }, [])

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    async function authorize(session) {
      if (!session) {
        if (active) setState({ status: 'signed-out' })
        return
      }
      try {
        const { profile, employee } = await loadAccess(session.user.id)
        if (!active) return
        setState(canManageEmployees(profile)
          ? { status: 'ready', profile, employee }
          : { status: 'denied', profile, employee })
      } catch (error) {
        if (active) setState({ status: 'error', error: errorMessage(error, 'Unable to verify HR access.') })
      }
    }
    supabase.auth.getSession().then(({ data }) => authorize(data.session)).catch((error) => {
      if (active) setState({ status: 'error', error: errorMessage(error) })
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (active && event === 'SIGNED_OUT') setState({ status: 'signed-out' })
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  // Signed-out visitors go to the HR tab of the employee sign-in page.
  useEffect(() => {
    if (state.status === 'signed-out') window.location.hash = '#/employee/hr-login'
  }, [state.status])

  async function signOut() {
    await supabase?.auth.signOut().catch(() => {})
    window.location.hash = '#/employee/hr-login'
  }

  if (state.status === 'unconfigured') {
    return <Notice title="HR workspace unavailable" text="Supabase is not configured for this site." />
  }
  if (state.status === 'loading' || state.status === 'signed-out') {
    return <section className="emp-center att-scope"><Loading>Checking HR access…</Loading></section>
  }
  if (state.status === 'error') {
    return <Notice title="We couldn't open the HR workspace" text={state.error} onSignOut={signOut} />
  }
  if (state.status === 'denied') {
    return (
      <Notice
        title="HR access required"
        text="This account does not have HR or company-admin permission. Access is granted by an administrator."
        onSignOut={signOut}
        link={isActiveEmployee(state.profile, state.employee) ? ['#/employee/dashboard', 'Go to my employee dashboard'] : null}
      />
    )
  }

  const { profile, employee } = state
  const name = profile.full_name || profile.email
  const initials = name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  const [, title, description] = HR_SECTIONS.find(([key]) => key === section)

  return (
    <div className="emp-shell hr-portal att-scope">
      <aside className={`emp-sidebar${menuOpen ? ' is-open' : ''}`}>
        <div className="emp-sidebar__top">
          <a className="emp-brand" href="#/admin/hr"><span><Logo /></span><strong>RPSL <small>HR workspace</small></strong></a>
          <button type="button" className="emp-sidebar__toggle" aria-expanded={menuOpen} aria-label="Toggle menu" onClick={() => setMenuOpen((open) => !open)}>☰</button>
        </div>
        <nav aria-label="HR sections" onClick={() => setMenuOpen(false)}>
          <div className="emp-nav__group">
            <p>HR</p>
            {HR_SECTIONS.map(([key, label]) => (
              <a key={key} href={hrHref(key)} className={section === key ? 'is-active' : ''} aria-current={section === key ? 'page' : undefined}>
                <span aria-hidden="true"><TabIcon name={icons[key]} /></span>{label}
              </a>
            ))}
          </div>
          <div className="emp-nav__group">
            <p>Switch</p>
            {isActiveEmployee(profile, employee) && <a href="#/employee/dashboard"><span aria-hidden="true"><TabIcon name="attendance" /></span>My attendance</a>}
            {RECRUITMENT_STAFF_ROLES.includes(profile.role) && <a href="#/login"><span aria-hidden="true"><TabIcon name="vacancies" /></span>Recruitment dashboard</a>}
          </div>
        </nav>
        <button type="button" className="emp-sidebar__signout" onClick={signOut}>Sign out</button>
      </aside>

      <div className="emp-main">
        <header className="emp-topbar">
          <span className="emp-topbar__office">RPSL · HR workspace</span>
          <NotificationBell />
          <div className="emp-topbar__user">
            <span aria-hidden="true">{initials}</span>
            <div><strong>{name}</strong><small>{profile.role.replace(/_/g, ' ')}</small></div>
          </div>
        </header>
        <div className="emp-content">
          <header className="emp-heading">
            <h1><Accent>{title}</Accent></h1>
            <p>{description}</p>
          </header>
          <HRWorkspace section={section} onNavigate={(key) => { window.location.hash = hrHref(key) }} />
        </div>
      </div>

      <BottomTabs
        label="HR tabs"
        tabs={[
          ...[['overview', 'Home', 'home'], ['employees', 'People', 'people'], ['attendance', 'Attendance', 'attendance'], ['leaves', 'Leave', 'leave']]
            .map(([key, label, icon]) => ({ label, icon, active: !menuOpen && section === key, onSelect: () => { setMenuOpen(false); window.location.hash = hrHref(key) } })),
          // The remaining sections are in the menu at the top of the page.
          { label: 'More', icon: 'more', active: menuOpen || !['overview', 'employees', 'attendance', 'leaves'].includes(section), onSelect: () => { setMenuOpen((open) => !open); window.scrollTo({ top: 0, behavior: 'instant' }) } },
        ]}
      />
    </div>
  )
}

function Notice({ title, text, onSignOut, link }) {
  return (
    <section className="emp-center att-scope">
      <div className="emp-denied">
        <h1><Accent>{title}</Accent></h1>
        <p>{text}</p>
        <div>
          {link && <a className="att-btn att-btn--primary" href={link[0]}>{link[1]}</a>}
          {onSignOut && <button type="button" className="att-btn att-btn--secondary" onClick={onSignOut}>Sign out</button>}
          {!onSignOut && <a className="att-btn att-btn--secondary" href="#/home">Back to website</a>}
        </div>
      </div>
    </section>
  )
}
