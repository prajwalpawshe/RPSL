import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage } from '../../lib/attendance.js'
import { Loading } from '../attendance/AttendanceUI.jsx'

// Landing page of the HR invitation email (?invite=1). Supabase signs the
// invited user in from the link; they choose a password here.
export default function SetPassword() {
  const [status, setStatus] = useState('loading') // loading | ready | invalid
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    if (!supabase) {
      setStatus('invalid')
      return undefined
    }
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
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(updateError.message)
        return
      }
      window.history.replaceState(null, '', window.location.pathname)
      window.location.hash = '#/employee/dashboard'
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="emp-center emp-center--brand att-scope">
      <div className="emp-denied">
        {status === 'loading' && <Loading>Opening your invitation…</Loading>}
        {status === 'invalid' && <>
          <h1>Invitation link expired</h1>
          <p>This invitation link is invalid or has already been used. Ask HR to send a new invitation, or sign in if you have already set your password.</p>
          <div><a className="att-btn att-btn--primary" href="#/employee/login">Go to employee sign in</a></div>
        </>}
        {status === 'ready' && <>
          <h1>Welcome to RPSL</h1>
          <p>Set a password for <strong>{email}</strong> to finish setting up your employee account.</p>
          <form className="att-form" onSubmit={handleSubmit} noValidate>
            <label>New password<input name="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" /></label>
            <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" /></label>
            {error && <p className="emp-login__message is-error" role="alert">{error}</p>}
            <button className="att-btn att-btn--navy" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Set password and continue'}</button>
          </form>
        </>}
      </div>
    </section>
  )
}
