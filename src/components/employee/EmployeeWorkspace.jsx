import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { APPROVER_ROLES } from '../../lib/vacancyApproval.js'
import Recruitment from './Recruitment.jsx'
import { DEFAULT_TIMEZONE, monthStart, todayInZone } from '../../lib/attendance.js'
import { canManageEmployees } from '../../lib/employeeAccess.js'
import { useCalendar, useNow } from './useEmployeeData.js'
import EmployeeDashboard from './EmployeeDashboard.jsx'
import MyAttendance from './MyAttendance.jsx'
import MyLeave from './MyLeave.jsx'
import MyProfile from './MyProfile.jsx'
import MyCorrections from './MyCorrections.jsx'
import NotificationBell from '../attendance/NotificationBell.jsx'
import BottomTabs, { TabIcon } from '../BottomTabs.jsx'
import Accent from '../Accent.jsx'
import { Logo } from '../icons.jsx'
import { useBackClose } from '../../lib/history.js'

const navigation = [
  { group: 'Overview', items: [['employee/dashboard', 'Dashboard', 'overview']] },
  { group: 'Attendance', items: [['employee/attendance', 'My Attendance', 'attendance'], ['employee/leave', 'Leave', 'leave'], ['employee/corrections', 'Corrections', 'fix']] },
  { group: 'Account', items: [['employee/profile', 'My Profile', 'profile']] },
]

const titles = {
  'employee/dashboard': 'Dashboard',
  'employee/attendance': 'My Attendance',
  'employee/leave': 'Leave',
  'employee/corrections': 'Corrections',
  'employee/work': 'Recruitment work',
  'employee/profile': 'My Profile',
}

const descriptions = {
  'employee/attendance': 'Your calendar and punch history.',
  'employee/leave': 'Apply for leave and follow your requests.',
  'employee/corrections': 'Fix a missed or wrong punch.',
  'employee/work': 'Vacancies, candidates and documents assigned to you.',
  'employee/profile': 'Your employee details.',
}

export default function EmployeeWorkspace({ route, profile, employee, settings, onSignOut }) {
  const [version, setVersion] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  useBackClose(menuOpen, () => setMenuOpen(false))
  const timeZone = settings?.timezone || DEFAULT_TIMEZONE
  useNow(60000) // keeps "today" correct across midnight
  const today = todayInZone(timeZone)
  const currentMonth = monthStart(today)
  const current = useCalendar(currentMonth, version)
  const todayRow = current.days.find((day) => day.calendar_date === today) || null
  const refresh = () => setVersion((value) => value + 1)
  // Recruitment work appears only for staff Main Admin has given access to.
  const approver = APPROVER_ROLES.includes(profile.role)
  const [grant, setGrant] = useState(null)
  useEffect(() => {
    if (approver) return
    supabase.from('staff_permissions').select('recruitment,documents').eq('profile_id', profile.id).maybeSingle()
      .then(({ data }) => setGrant(data || {}))
  }, [approver, profile.id])
  const access = approver ? { recruitment: true, documents: true } : grant || {}
  const canWork = Boolean(access.recruitment || access.documents)
  const groups = canWork ? [navigation[0], navigation[1], { group: 'Recruitment', items: [['employee/work', 'Recruitment work', 'vacancies']] }, navigation[2]] : navigation
  const page = titles[route] && (route !== 'employee/work' || canWork) ? route : 'employee/dashboard'
  const name = employee.full_name || profile.full_name || profile.email
  const initials = name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()

  const shared = { employee, profile, settings, timeZone, today, currentMonth, current, todayRow, version, refresh }

  return (
    <div className="emp-shell att-scope">
      <aside className={`emp-sidebar${menuOpen ? ' is-open' : ''}`}>
        <div className="emp-sidebar__top">
          <a className="emp-brand" href="#/employee/dashboard"><span><Logo /></span><strong>RPSL <small>Employee</small></strong></a>
          <button type="button" className="emp-sidebar__toggle" aria-expanded={menuOpen} aria-label="Toggle menu" onClick={() => setMenuOpen((open) => !open)}>☰</button>
        </div>
        <nav aria-label="Employee sections" onClick={() => setMenuOpen(false)}>
          {groups.map((section) => (
            <div key={section.group} className="emp-nav__group">
              <p>{section.group}</p>
              {section.items.map(([path, label, icon]) => (
                <a key={path} href={`#/${path}`} className={page === path ? 'is-active' : ''} aria-current={page === path ? 'page' : undefined}>
                  <span aria-hidden="true"><TabIcon name={icon} /></span>{label}
                </a>
              ))}
            </div>
          ))}
          {canManageEmployees(profile) && (
            <div className="emp-nav__group">
              <p>HR</p>
              <a href="#/admin/hr"><span aria-hidden="true"><TabIcon name="workspace" /></span>HR workspace</a>
            </div>
          )}
        </nav>
        <button type="button" className="emp-sidebar__signout" onClick={onSignOut}>Sign out</button>
      </aside>

      <div className="emp-main">
        <header className="emp-topbar">
          <span className="emp-topbar__office">{settings?.office_name || 'RPSL'} · {timeZone}</span>
          <NotificationBell timeZone={timeZone} />
          <div className="emp-topbar__user">
            <span aria-hidden="true">{initials}</span>
            <div><strong>{name}</strong><small>{employee.employee_code} · {employee.designation || 'Employee'}</small></div>
          </div>
        </header>
        <div className="emp-content">
          <header className="emp-heading">
            <h1><Accent>{titles[page]}</Accent></h1>
            <p>{descriptions[page] || `Welcome back, ${name.split(' ')[0]}.`}</p>
          </header>
          {page === 'employee/dashboard' && <EmployeeDashboard {...shared} />}
          {page === 'employee/attendance' && <MyAttendance {...shared} />}
          {page === 'employee/leave' && <MyLeave {...shared} />}
          {page === 'employee/corrections' && <MyCorrections {...shared} />}
          {page === 'employee/profile' && <MyProfile {...shared} />}
          {page === 'employee/work' && <Recruitment profile={profile} access={access} />}
        </div>
      </div>

      <BottomTabs
        label="Employee tabs"
        tabs={[['employee/dashboard', 'Home', 'home'], ['employee/attendance', 'Attendance', 'attendance'], ['employee/leave', 'Leave', 'leave'], ['employee/corrections', 'Fix', 'fix'], ...(canWork ? [['employee/work', 'Work', 'applications']] : []), ['employee/profile', 'Profile', 'profile']]
          .map(([path, label, icon]) => ({ label, icon, active: page === path, onSelect: () => { setMenuOpen(false); window.location.hash = `#/${path}` } }))}
      />
    </div>
  )
}
