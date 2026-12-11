import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import './EmployeePortal.css'

const adminSections = [
  ['admin/employees', 'Employee Overview'],
  ['admin/attendance', 'Attendance Management'],
  ['admin/leaves', 'Leave Requests'],
  ['admin/holidays', 'Holidays'],
  ['admin/reports', 'Attendance Reports'],
]

export default function EmployeeAdminPortal({ route }) {
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const navigation = document.querySelector('.nav')
    if (navigation) navigation.classList.add('nav--hidden')
    return () => navigation?.classList.remove('nav--hidden')
  }, [])

  useEffect(() => {
    let active = true
    async function authorize() {
      if (!supabase) {
        setError('Supabase is not configured.')
        setLoading(false)
        return
      }
      const { data: sessionData } = await supabase.auth.getSession()
      const currentSession = sessionData?.session
      if (!currentSession) {
        setError('Sign in as an HR or company administrator.')
        setLoading(false)
        return
      }
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('role,is_active')
        .eq('id', currentSession.user.id)
        .maybeSingle()
      if (!active) return
      if (profileError || !data || !data.is_active || !['super_admin', 'admin', 'hr_admin', 'company_admin'].includes(data.role)) {
        setError(profileError?.message || 'This account does not have employee-management permission.')
        setLoading(false)
        return
      }
      setAuthorized(true)
      setLoading(false)
    }
    authorize()
    return () => { active = false }
  }, [])

  if (loading) return <section className="employee-shell"><p className="employee-state">Checking employee-admin permission…</p></section>

  if (!authorized) return (
    <section className="employee-shell">
      <div className="employee-card">
        <h1>Unauthorized</h1>
        <p className="employee-state is-error" role="alert">{error}</p>
        <a href="#/login">Return to recruitment admin sign in</a>
      </div>
    </section>
  )

  const title = adminSections.find(([path]) => route.startsWith(path))?.[1] || 'Employee Management'
  return (
    <section className="employee-admin">
      <aside>
        <a className="employee-shell__brand" href="#/admin/employees"><span>R</span><strong>RPSL <small>Staff admin</small></strong></a>
        <nav aria-label="Employee administration">
          {adminSections.map(([path, label]) => (
            <a key={path} className={route.startsWith(path) ? 'is-active' : ''} href={`#/${path}`}>{label}</a>
          ))}
        </nav>
        <a href="#/login">Recruitment admin dashboard</a>
      </aside>
      <main>
        <header><p>Employee management</p><h1>{title}</h1></header>
        <section className="employee-card">
          <p>This area is isolated from candidate recruitment records. Employee data is loaded only after the employee module migration is applied.</p>
        </section>
      </main>
    </section>
  )
}
