import { useEffect, useState } from 'react'
import { DemoLoginButton } from '../DemoAccess.jsx'
import { isSupabaseConfigured, setAuthPersistence, supabase } from '../../lib/supabase.js'
import { isActiveEmployee, loadAccess } from '../../lib/employeeAccess.js'
import { DEFAULT_TIMEZONE, errorMessage } from '../../lib/attendance.js'
import { ArrowRight, Logo } from '../icons.jsx'
import '../AuthPanel.css'
import '../attendance/attendance.css'
import Accent from '../Accent.jsx'

const video = `${import.meta.env.BASE_URL}ship-terminal.mp4`

const text = {
  eyebrow: 'RPSL staff portal',
  title: <>Your workday.<br /><em>On course.</em></>,
  intro: 'One sign-in for employees, HR and administrators. Your account opens the right dashboard.',
  features: ['Punch in, attendance and leave', 'Vacancies, CVs and documents', 'HR records and approvals', 'Admin review and publishing'],
}

// Where each role lands. Anyone else is treated as an office employee.
const HR_ONLY = ['hr_admin', 'hr_manager']
const DASHBOARD = ['super_admin', 'admin', 'company_admin', 'recruitment_executive', 'document_verification_executive', 'viewer']

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

function OfficeClock() {
  const now = useClock()
  const time = new Intl.DateTimeFormat('en-IN', { timeZone: DEFAULT_TIMEZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).format(now).toUpperCase()
  const day = new Intl.DateTimeFormat('en-IN', { timeZone: DEFAULT_TIMEZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  return (
    <div className="emp-auth__clock" aria-label={`Office time ${time}`}>
      <span className="emp-auth__pulse" aria-hidden="true" />
      <div>
        <small>Office time · India</small>
        <strong>{time}</strong>
        <small>{day}</small>
      </div>
    </div>
  )
}

export default function EmployeeLogin({ mode, notice = '', onEmployeeSignedIn }) {
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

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

      if (DASHBOARD.includes(profile.role)) {
        window.location.hash = '#/login'
        return
      }
      if (HR_ONLY.includes(profile.role)) {
        window.location.hash = '#/admin/hr'
        return
      }

      if (!isActiveEmployee(profile, employee)) {
        if (employee) {
          await rejectAndSignOut(`Your employee record is marked "${employee.employment_status}". Contact HR.`)
        } else {
          await rejectAndSignOut('This account is not registered as RPSL staff. Applicants should use Candidate Login.')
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
    const email = document.querySelector('.emp-auth [name="email"]')?.value?.trim()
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
    <section className="auth emp-auth emp-auth--employee">
      <video className="auth__video emp-auth__video is-active" src={video} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
      <div className="auth__shade" />
      <div className="emp-auth__glow" aria-hidden="true" />

      <header className="emp-auth__bar">
        <a className="emp-auth__brand" href="#/home" aria-label="RPSL home"><Logo className="emp-auth__logo" /><strong>RPSL</strong></a>
        <a className="emp-auth__back" href="#/home">← Back to website</a>
      </header>

      <div className="auth__copy emp-auth__copy">
        <p>{text.eyebrow}</p>
        <h1><Accent>{text.title}</Accent></h1>
        <span>{text.intro}</span>
        <ul className="emp-auth__features">
          {text.features.map((feature, index) => (
            <li key={feature} style={{ '--delay': `${120 + index * 70}ms` }}>{feature}</li>
          ))}
        </ul>
        <OfficeClock />
      </div>

      <div className="auth__panel emp-auth__panel">
        <div className="auth__top">
          <div><p>Employee · HR · Admin</p><h2 className="emp-auth__heading">Staff Login</h2></div>
          <div className="auth__seal" aria-hidden="true">RPSL</div>
        </div>

        <form className="auth__form" onSubmit={handleSubmit} noValidate>
          <label>Work email
            <input name="email" type="email" autoComplete="email" placeholder="name@rpsl.com" />
          </label>
          <label>Password
            <span className="auth__password-field">
              <input name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
            </span>
          </label>
          <div className="auth__options">
            <label className="auth__remember"><input type="checkbox" name="remember" /><span>Keep me signed in</span></label>
            <button type="button" onClick={handleForgotPassword} disabled={busy}>Forgot password?</button>
          </div>
          {(error || notice) && <p className={`auth__message${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}</p>}
          {info && <p className="auth__message" role="status">{info}</p>}
          {!isSupabaseConfigured && <p className="auth__message is-error">Supabase is not configured for this build.</p>}
          <button className="auth__submit" type="submit" disabled={busy || !isSupabaseConfigured}>
            {busy ? 'Signing in…' : 'Sign in securely'}
            <span><ArrowRight /></span>
          </button>
        </form>

        <DemoLoginButton />
        <p className="emp-auth__secure"><span aria-hidden="true">●</span> Invitation-only accounts · Encrypted sign-in</p>
        <p className="auth__register">Applying for a job? <a href="#/login">Candidate Login</a></p>
      </div>
    </section>
  )
}
