import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage } from '../../lib/attendance.js'
import { canManageEmployees, loadAccess } from '../../lib/employeeAccess.js'
import { ArrowRight, Logo } from '../icons.jsx'
import '../AuthPanel.css'

const video = `${import.meta.env.BASE_URL}ship-terminal.mp4`

// Landing page of the HR invitation email (?invite=1). Supabase signs the
// invited user in from the link; they choose a password here.
export default function SetPassword() {
  const [status, setStatus] = useState(supabase ? 'loading' : 'invalid') // loading | ready | invalid
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    supabase.auth.getSession()
      .then(({ data }) => {
        if (!active) return
        if (data.session) {
          setEmail(data.session.user.email || '')
          setStatus('ready')
        } else setStatus('invalid')
      })
      .catch(() => { if (active) setStatus('invalid') })
    return () => { active = false }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') || '')
    const confirm = String(form.get('confirm') || '')
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const { data, error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(updateError.message)
        return
      }
      // HR users land in the HR workspace, everyone else on their dashboard.
      const { profile } = await loadAccess(data.user.id).catch(() => ({ profile: null }))
      window.history.replaceState(null, '', window.location.pathname)
      window.location.hash = canManageEmployees(profile) ? '#/admin/hr' : '#/employee/dashboard'
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="auth emp-auth emp-auth--center">
      <video className="auth__video emp-auth__video is-active" src={video} autoPlay muted loop playsInline aria-hidden="true" />
      <div className="auth__shade" />
      <div className="emp-auth__glow" aria-hidden="true" />
      <header className="emp-auth__bar">
        <a className="emp-auth__brand" href="#/home" aria-label="RPSL home"><Logo className="emp-auth__logo" /><strong>RPSL</strong></a>
      </header>

      <div className="auth__panel emp-auth__panel">
        <div className="auth__top">
          <div>
            <p>{status === 'invalid' ? 'Invitation' : 'Account setup'}</p>
            <h2>{status === 'invalid' ? 'Link expired' : 'Welcome to RPSL'}</h2>
          </div>
          <div className="auth__seal" aria-hidden="true">RPSL</div>
        </div>

        {status === 'loading' && <p className="auth__message" role="status">Opening your invitation…</p>}

        {status === 'invalid' && <>
          <p className="emp-auth__lead">This invitation link is invalid or has already been used. Ask HR to send a new invitation, or sign in if you have already set your password.</p>
          <a className="auth__submit" href="#/employee/login">Go to sign in<span><ArrowRight /></span></a>
        </>}

        {status === 'ready' && (
          <form className="auth__form" onSubmit={handleSubmit} noValidate>
            <p className="emp-auth__lead">Choose a password for <strong>{email}</strong> to finish setting up your account.</p>
            <label>New password
              <span className="auth__password-field">
                <input name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
              </span>
            </label>
            <label>Confirm password<input name="confirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Type it again" /></label>
            {error && <p className="auth__message is-error" role="alert">{error}</p>}
            <button className="auth__submit" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Set password and continue'}<span><ArrowRight /></span></button>
          </form>
        )}
      </div>
    </section>
  )
}
