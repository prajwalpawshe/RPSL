import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import { canManageEmployees, isActiveEmployee, loadAccess, loadOfficeSettings } from '../lib/employeeAccess.js'
import { errorMessage } from '../lib/attendance.js'
import EmployeeLogin from './employee/EmployeeLogin.jsx'
import SetPassword from './employee/SetPassword.jsx'
import EmployeeWorkspace from './employee/EmployeeWorkspace.jsx'
import { Loading } from './attendance/AttendanceUI.jsx'
import './EmployeePortal.css'

const loginRoutes = ['employee/login', 'employee/hr-login']

export default function EmployeePortal({ route }) {
  // status: loading | signed-out | ready | not-employee | error
  const [state, setState] = useState({ status: isSupabaseConfigured ? 'loading' : 'signed-out' })

  useEffect(() => {
    const navigation = document.querySelector('.nav')
    navigation?.classList.add('nav--hidden')
    return () => navigation?.classList.remove('nav--hidden')
  }, [])

  const evaluate = useCallback(async (session) => {
    if (!session) {
      setState({ status: 'signed-out' })
      return null
    }
    try {
      const [{ profile, employee }, settings] = await Promise.all([
        loadAccess(session.user.id),
        loadOfficeSettings().catch(() => null),
      ])
      const next = isActiveEmployee(profile, employee)
        ? { status: 'ready', session, profile, employee, settings }
        : { status: 'not-employee', session, profile, employee }
      setState(next)
      return next
    } catch (error) {
      setState({ status: 'error', session, error: errorMessage(error, 'Unable to verify your employee account.') })
      return null
    }
  }, [])

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return
        if (error) setState({ status: 'signed-out', notice: error.message })
        else evaluate(data.session)
      })
      .catch((error) => { if (active) setState({ status: 'signed-out', notice: errorMessage(error) }) })

    // Expired or revoked sessions: return to the sign-in page with a notice.
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (active && event === 'SIGNED_OUT') {
        setState((current) => (current.status === 'signed-out' ? current : { status: 'signed-out', notice: 'Your session has ended. Please sign in again.' }))
      }
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [evaluate])

  useEffect(() => {
    if (state.status === 'ready' && route === 'employee/login') window.location.hash = '#/employee/dashboard'
  }, [state.status, route])

  async function signOut() {
    if (supabase) await supabase.auth.signOut().catch(() => {})
    setState({ status: 'signed-out', notice: 'You have signed out.' })
    window.location.hash = '#/employee/login'
  }

  async function handleEmployeeSignedIn(session) {
    const next = await evaluate(session)
    if (next?.status === 'ready' && loginRoutes.includes(route)) window.location.hash = '#/employee/dashboard'
    return next
  }

  if (route === 'employee/set-password') return <SetPassword />

  if (state.status === 'loading') {
    return <section className="emp-center att-scope"><Loading>Checking your secure session…</Loading></section>
  }

  if (loginRoutes.includes(route) || state.status === 'signed-out') {
    return (
      <EmployeeLogin
        mode={route === 'employee/hr-login' ? 'hr' : 'employee'}
        notice={state.status === 'signed-out' ? state.notice : ''}
        onEmployeeSignedIn={handleEmployeeSignedIn}
      />
    )
  }

  if (state.status === 'error') {
    return (
      <section className="emp-center att-scope">
        <div className="emp-denied">
          <h1>We couldn't open your workspace</h1>
          <p>{state.error}</p>
          <div>
            <button type="button" className="att-btn att-btn--primary" onClick={() => evaluate(state.session)}>Try again</button>
            <button type="button" className="att-btn att-btn--secondary" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </section>
    )
  }

  if (state.status === 'not-employee') {
    const isHr = canManageEmployees(state.profile)
    const exited = state.employee && state.employee.employment_status !== 'Active'
    return (
      <section className="emp-center att-scope">
        <div className="emp-denied">
          <h1>Employee access unavailable</h1>
          <p>
            {exited
              ? `Your employee record is marked "${state.employee.employment_status}". Contact HR if this is wrong.`
              : isHr
                ? 'Your HR account does not have an employee record yet, so attendance is not available. You can still use the HR workspace.'
                : 'This account is not registered as an RPSL employee. Employee accounts are created by HR.'}
          </p>
          <div>
            {isHr && <a className="att-btn att-btn--primary" href="#/admin/hr">Open HR workspace</a>}
            <button type="button" className="att-btn att-btn--secondary" onClick={signOut}>Sign out</button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <EmployeeWorkspace
      route={route}
      profile={state.profile}
      employee={state.employee}
      settings={state.settings}
      onSignOut={signOut}
    />
  )
}
