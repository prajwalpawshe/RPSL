import { useState } from 'react'
import { isSupabaseConfigured, setAuthPersistence, supabase } from '../../lib/supabase.js'
import { canManageEmployees, isActiveEmployee, loadAccess } from '../../lib/employeeAccess.js'
import { errorMessage } from '../../lib/attendance.js'
import '../attendance/attendance.css'

const copy = {
  employee: {
    eyebrow: 'Employee portal',
    title: 'Employee sign in',
    intro: 'Punch in, view your attendance calendar and apply for leave.',
    email: 'Company email',
    placeholder: 'name@rpsl.com',
  },
  hr: {
    eyebrow: 'HR workspace',
    title: 'HR sign in',
    intro: 'Manage employees, attendance, leave approvals and payroll inputs.',
    email: 'HR / admin email',
    placeholder: 'hr@rpsl.com',
  },
}

export default function EmployeeLogin({ mode, notice = '', onEmployeeSignedIn }) {
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const text = copy[mode]

  async function rejectAndSignOut(message) {
    await supabase.auth.signOut().catch(() => {})
    setError(message)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setInfo('')
    if (!supabase) {
      setError('Sign-in is unavailable until Supabase is configured.')
      return
    }
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') || '').trim().toLowerCase()
    const password = String(form.get('password') || '')
    if (!email || !password) {
      setError('Enter your email and password.')
      return
    }

    setBusy(true)
    try {
      setAuthPersistence(form.get('remember') === 'on')
      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) {
        const unconfirmed = /confirm/i.test(signInError.message)
        setError(unconfirmed
          ? 'Your account is not confirmed yet. Open the invitation email from RPSL and set your password first.'
          : 'Incorrect email or password, or this account has not been invited yet.')
        return
      }

      const { profile, employee } = await loadAccess(data.session.user.id)
      if (!profile?.is_active) {
        await rejectAndSignOut('This account is inactive. Contact HR.')
        return
      }

      if (mode === 'hr') {
        if (!canManageEmployees(profile)) {
          await rejectAndSignOut('This account does not have HR permission. Employees should use the Employee tab.')
          return
        }
        window.location.hash = '#/admin/hr'
        return
      }

      if (!isActiveEmployee(profile, employee)) {
        if (canManageEmployees(profile)) {
          await rejectAndSignOut('This is an HR account without an employee record. Use the HR tab, or ask an admin to add you as an employee.')
        } else if (employee) {
          await rejectAndSignOut(`Your employee record is marked "${employee.employment_status}". Contact HR.`)
        } else {
          await rejectAndSignOut('This account is not registered as an RPSL employee. Candidates should use the candidate sign-in.')
        }
        return
      }
      await onEmployeeSignedIn(data.session)
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to sign in. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleForgotPassword() {
    setError('')
    setInfo('')
    const email = document.querySelector('.emp-login [name="email"]')?.value?.trim()
    if (!email) {
      setError('Enter your email address first, then choose Forgot password.')
      return
    }
    if (!supabase) return
    setBusy(true)
    try {
      const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}?reset=1&portal=${mode}`
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
      if (resetError) setError(resetError.message)
      else setInfo('If an account exists for that email, a password reset link has been sent.')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="emp-login att-scope">
      <div className="emp-login__intro">
        <a className="emp-brand emp-brand--light" href="#/home"><span>R</span><strong>RPSL <small>Staff portal</small></strong></a>
        <div>
          <p>{text.eyebrow}</p>
          <h1>Your workday,<br /><em>on course.</em></h1>
          <span>{text.intro}</span>
        </div>
        <a className="emp-login__back" href="#/home">← Back to website</a>
      </div>

      <div className="emp-login__panel">
        <nav className="att-tabs emp-login__tabs" aria-label="Sign in as">
          <a href="#/employee/login" className={mode === 'employee' ? 'is-active' : ''} aria-current={mode === 'employee' ? 'page' : undefined}>Employee</a>
          <a href="#/employee/hr-login" className={mode === 'hr' ? 'is-active' : ''} aria-current={mode === 'hr' ? 'page' : undefined}>HR</a>
        </nav>
        <h2>{text.title}</h2>
        <p className="emp-login__lead">{mode === 'hr' ? 'For HR and company administrators.' : 'Accounts are created by HR. There is no public registration.'}</p>

        <form className="att-form" onSubmit={handleSubmit} noValidate>
          <label>{text.email}<input name="email" type="email" autoComplete="email" placeholder={text.placeholder} /></label>
          <label>Password
            <span className="emp-password">
              <input name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter password" />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
            </span>
          </label>
          <div className="emp-login__options">
            <label className="att-form__check"><input type="checkbox" name="remember" />Keep me signed in</label>
            <button type="button" onClick={handleForgotPassword} disabled={busy}>Forgot password?</button>
          </div>
          {(error || notice) && <p className={`emp-login__message${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</p>}
          {info && <p className="emp-login__message" role="status">{info}</p>}
          {!isSupabaseConfigured && <p className="emp-login__message is-error">Supabase is not configured for this build.</p>}
          <button className="att-btn att-btn--navy emp-login__submit" type="submit" disabled={busy || !isSupabaseConfigured}>
            {busy ? 'Signing in…' : mode === 'hr' ? 'Sign in to HR workspace' : 'Sign in securely'}
          </button>
        </form>
        <p className="emp-login__foot">Candidate or recruitment admin? <a href="#/login">Use the main sign-in</a></p>
      </div>
    </section>
  )
}
