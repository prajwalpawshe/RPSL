import { useEffect, useState } from 'react'
import { isSupabaseConfigured, setAuthPersistence, supabase } from '../lib/supabase.js'
import './EmployeePortal.css'

const employeeRoutes = [
  ['employee/dashboard', 'Dashboard'],
  ['employee/attendance', 'Attendance'],
  ['employee/leave', 'Leave'],
  ['employee/profile', 'Profile'],
]

export default function EmployeePortal({ route }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [employee, setEmployee] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const navigation = document.querySelector('.nav')
    if (navigation) navigation.classList.add('nav--hidden')
    return () => navigation?.classList.remove('nav--hidden')
  }, [])

  useEffect(() => {
    if (session && route === 'employee/login') {
      window.location.hash = '#/employee/dashboard'
    }
  }, [session, route])

  useEffect(() => {
    let active = true
    if (!supabase) {
      setLoading(false)
      setError('Supabase is not configured.')
      return undefined
    }
    supabase.auth.getSession().then(async ({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) {
        setError(sessionError.message)
        setLoading(false)
        return
      }
      if (!data.session) {
        setSession(null)
        setLoading(false)
        return
      }
      await authorize(data.session, active)
    }).catch((requestError) => {
      if (active) {
        setError(requestError instanceof Error ? requestError.message : 'Unable to restore your session.')
        setLoading(false)
      }
    })
    return () => { active = false }
  }, [])

  async function authorize(currentSession, active) {
    const { data, error: profileError } = await supabase
      .from('profiles')
      .select('full_name,email,role,is_active')
      .eq('id', currentSession.user.id)
      .maybeSingle()
    if (!active()) return
    if (profileError || !data) {
      setError(profileError?.message || 'This account is not authorized for employee access.')
      setLoading(false)
      return
    }
    if (!data.is_active || data.role !== 'employee') {
      setError('Employee access is restricted to active employee accounts.')
      setLoading(false)
      return
    }
    const { data: employeeData, error: employeeError } = await supabase
      .from('employee_profiles')
      .select('id,employee_code,full_name,work_email,phone,department_id,designation,joining_date,employment_status')
      .eq('user_id', currentSession.user.id)
      .maybeSingle()
    if (!active()) return
    if (employeeError) {
      setError(employeeError.message)
      setLoading(false)
      return
    }
    if (!employeeData || employeeData.employment_status !== 'Active') {
      setError('Your employee profile is missing or inactive. Contact HR.')
      setLoading(false)
      return
    }
    setProfile(data)
    setEmployee(employeeData)
    setSession(currentSession)
    setLoading(false)
  }

  async function handleLogin(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!supabase) {
      setError('Supabase is not configured.')
      return
    }
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') || '').trim().toLowerCase()
    const password = String(form.get('password') || '')
    if (!email || !password) {
      setError('Enter your company email and password.')
      return
    }
    setBusy(true)
    setAuthPersistence(form.get('remember') === 'on')
    const { data, error: loginError } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (loginError) {
      setError('Unable to sign in. Check that the account is invited and confirmed.')
      return
    }
    await authorize(data.session, () => true)
  }

  async function handleLogout() {
    if (supabase) await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
    setEmployee(null)
    window.location.hash = '#/employee/login'
  }

  if (loading) return <section className="employee-shell"><p className="employee-state">Loading secure employee session…</p></section>

  if (!session || route === 'employee/login') {
    return (
      <section className="employee-login">
        <div className="employee-login__panel">
          <a className="employee-login__brand" href="#/home"><span>R</span><strong>RPSL <small>Employee portal</small></strong></a>
          <div className="employee-login__heading"><p>Secure employee access</p><h1>Sign in</h1></div>
          <form onSubmit={handleLogin}>
            <label>Company email<input name="email" type="email" autoComplete="email" placeholder="name@rpsl.com" /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" placeholder="Enter password" /></label>
            <label className="employee-login__remember"><input type="checkbox" name="remember" />Keep me signed in</label>
            {error && <p className="employee-state is-error" role="alert">{error}</p>}
            {notice && <p className="employee-state" role="status">{notice}</p>}
            <button type="submit" disabled={busy || !isSupabaseConfigured}>{busy ? 'Signing in…' : 'Sign in securely'}</button>
          </form>
          <a href="#/login">Candidate or recruitment admin sign in</a>
        </div>
      </section>
    )
  }

  const pageName = employeeRoutes.find(([path]) => path === route)?.[1] || 'Dashboard'

  return (
    <section className="employee-shell">
      <aside className="employee-shell__sidebar">
        <a className="employee-shell__brand" href="#/employee/dashboard"><span>R</span><strong>RPSL <small>Employee</small></strong></a>
        <nav aria-label="Employee sections">
          {employeeRoutes.map(([path, label]) => (
            <a key={path} className={route === path ? 'is-active' : ''} href={`#/${path}`}>{label}</a>
          ))}
        </nav>
        <button type="button" onClick={handleLogout}>Sign out</button>
      </aside>
      <main className="employee-shell__main">
        <header><p>Employee workspace</p><h1>{pageName}</h1></header>
        {error && <p className="employee-state is-error" role="alert">{error}</p>}
        <section className="employee-card">
          <p className="employee-card__eyebrow">Welcome</p>
          <h2>{employee.full_name || profile.full_name}</h2>
          <p>{employee.employee_code} · {employee.designation || 'Employee'}</p>
          {route === 'employee/dashboard' && <p>Attendance and leave widgets will load from the new employee database tables.</p>}
          {route === 'employee/attendance' && <p>Monthly attendance and punch controls are enabled after the employee database migration is applied.</p>}
          {route === 'employee/leave' && <p>Leave requests and approvals are enabled after the employee database migration is applied.</p>}
          {route === 'employee/profile' && <p>Official email: {employee.work_email || session.user.email}</p>}
        </section>
      </main>
    </section>
  )
}
