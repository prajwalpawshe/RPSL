import { useEffect, useState } from 'react'
import { ArrowRight } from './icons.jsx'
import AdminDashboard from './AdminDashboard.jsx'
import CandidateDashboard from './candidate/CandidateDashboard.jsx'
import { isSupabaseConfigured, setAuthPersistence, supabase, confirmationHandled, emailConfirmed } from '../lib/supabase.js'
import { DemoLoginButton } from './DemoAccess.jsx'
import { toE164 } from '../lib/phone.js'
import './AuthPanel.css'

const terminalVideo = `${import.meta.env.BASE_URL}ship-terminal.mp4`
const staffRoles = ['super_admin', 'admin', 'company_admin', 'hr_admin', 'hr_manager', 'recruitment_executive', 'document_verification_executive', 'viewer']

function isRecoveryLink() {
  return new URLSearchParams(window.location.search).has('reset')
    || window.location.hash.toLowerCase().includes('type=recovery')
}

// An expired or already used confirmation link says so in the address.
function linkError() {
  return window.location.hash.includes('error_code=')
    ? 'That email link has expired or was already used. Sign in, or register again to get a new one.'
    : ''
}

// Candidates often open the email on a phone, which cannot reach a developer's
// computer, so links requested during local testing go to the live site.
function confirmationUrl() {
  return ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'https://prajwalpawshe.github.io/RPSL/'
    : `${window.location.origin}${import.meta.env.BASE_URL}`
}

export default function PortalAuth() {
  const [role, setRole] = useState('candidate')
  const [mode, setMode] = useState(isRecoveryLink() ? 'reset' : 'login')
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [previewMode, setPreviewMode] = useState(false)
  const [error, setError] = useState(linkError)
  const [notice, setNotice] = useState(() => (emailConfirmed ? 'Your email is confirmed. Sign in to continue.' : ''))
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [vacancies, setVacancies] = useState([])

  useEffect(() => {
    if (!supabase || isRecoveryLink()) return undefined
    let active = true
    confirmationHandled.then(() => supabase.auth.getSession())
      .then(async ({ data, error: sessionError }) => {
        if (!active) return
        if (sessionError) {
          setError(sessionError.message)
          return
        }
        if (data.session) await authorizeSession(data.session, null, () => active)
      })
      .catch((sessionError) => {
        if (active) setError(`Unable to restore your session: ${sessionError instanceof Error ? sessionError.message : 'Please try signing in again.'}`)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const navigation = document.querySelector('.nav')
    if (navigation) navigation.classList.toggle('nav--hidden', Boolean(session || previewMode))
    return () => navigation?.classList.remove('nav--hidden')
  }, [session, previewMode])

  useEffect(() => {
    if (mode !== 'register' || !supabase) return
    supabase.from('vacancies').select('id,job_title,location').eq('status', 'Open').order('created_at', { ascending: false })
      .then(({ data, error: vacancyError }) => {
        if (vacancyError) setError(`Unable to load open vacancies: ${vacancyError.message}`)
        else setVacancies(data || [])
      })
  }, [mode])

  async function rejectSession(message, isActive) {
    try {
      const { error: logoutError } = await supabase.auth.signOut()
      if (logoutError) throw logoutError
    } catch (logoutError) {
      if (isActive()) setError(`${message} Could not sign out: ${logoutError instanceof Error ? logoutError.message : 'Please try again.'}`)
      return false
    }
    if (isActive()) setError(message)
    return false
  }

  async function authorizeSession(currentSession, requestedRole, isActive = () => true) {
    let data
    let profileError
    try {
      ({ data, error: profileError } = await supabase
        .from('profiles')
        .select('role,is_active,full_name')
        .eq('id', currentSession.user.id)
        .maybeSingle())
    } catch (requestError) {
      if (!isActive()) return false
      return rejectSession(`Unable to verify your account: ${requestError instanceof Error ? requestError.message : 'Please try again.'}`, isActive)
    }
    if (!isActive()) return false
    if (profileError || !data || !data.is_active) {
      return rejectSession(profileError?.message || 'This account does not have an active RPSL profile.', isActive)
    }

    const isStaff = staffRoles.includes(data.role)
    // Office employees use the employee portal, not the candidate workspace.
    if (data.role === 'employee') {
      if (requestedRole === null) {
        window.location.hash = '#/employee/dashboard'
        return false
      }
      return rejectSession('Staff accounts sign in with Staff Login.', isActive)
    }
    if (requestedRole === 'candidate' && data.role !== 'candidate') {
      return rejectSession('Staff accounts sign in with Staff Login.', isActive)
    }

    setProfile(data)
    setRole(isStaff ? 'admin' : 'candidate')
    setSession(currentSession)
    setPreviewMode(false)
    setError('')
    setNotice('')
    return true
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    const email = String(form.get('identity') || form.get('email') || '').trim().toLowerCase()
    const password = String(form.get('password') || '')

    if (mode === 'reset') {
      if (password.length < 8) {
        setError('Use a password with at least 8 characters.')
        return
      }
      if (!supabase) {
        setError('Connect Supabase to enable password recovery.')
        return
      }
      setBusy(true)
      let updateError
      try {
        ({ error: updateError } = await supabase.auth.updateUser({ password }))
      } catch (requestError) {
        setBusy(false)
        setError(requestError instanceof Error ? requestError.message : 'Unable to update your password. Please try again.')
        return
      }
      if (!updateError) await supabase.auth.signOut()
      setBusy(false)
      if (updateError) setError(updateError.message)
      else {
        // Reset links sent from the employee or HR sign-in page return there.
        const portal = new URLSearchParams(window.location.search).get('portal')
        if (portal === 'employee' || portal === 'hr') {
          window.history.replaceState({}, document.title, window.location.pathname)
          window.location.hash = portal === 'hr' ? '#/employee/hr-login' : '#/employee/login'
          return
        }
        setMode('login')
        setNotice('Password updated. Sign in with your new password.')
        window.history.replaceState({}, document.title, `${window.location.pathname}#/login`)
      }
      return
    }

    if (!email || !password) {
      setError('Enter your email and password to continue.')
      return
    }
    if (mode === 'register') {
      const fullName = String(form.get('fullName') || '').trim()
      const mobile = String(form.get('phone') || '').trim()
      const category = String(form.get('category') || '')
      if (!fullName || !mobile) {
        setError('Enter your full name and mobile number.')
        return
      }
      if (!toE164(mobile)) {
        setError('Enter a valid mobile number, with the country code if it is not Indian.')
        return
      }
      if (password.length < 8) {
        setError('Use a password with at least 8 characters.')
        return
      }
      if (!supabase) {
        setError('Connect the Supabase project to create candidate accounts.')
        return
      }
      setBusy(true)
      setAuthPersistence(form.get('remember') === 'on')
      let data
      let signupError
      try {
        ({ data, error: signupError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: confirmationUrl(),
            data: {
              full_name: fullName,
              mobile: toE164(mobile),
              category,
              vacancy_id: String(form.get('vacancy_id') || ''),
            },
          },
        }))
      } catch (requestError) {
        setBusy(false)
        setError(requestError instanceof Error ? requestError.message : 'Unable to create your profile. Please try again.')
        return
      }
      setBusy(false)
      if (signupError) {
        setError(signupError.message)
        return
      }
      if (data.session) {
        await authorizeSession(data.session, 'candidate')
      } else {
        setNotice('Your profile is registered. Confirm your email using the link we sent, then sign in to verify your mobile number.')
        setMode('login')
      }
      return
    }

    if (!supabase) {
      setError('Secure sign-in is unavailable until Supabase is configured. Use the sample preview to explore the dashboard.')
      return
    }

    setBusy(true)
    setAuthPersistence(form.get('remember') === 'on')
    let data
    let loginError
    try {
      ({ data, error: loginError } = await supabase.auth.signInWithPassword({ email, password }))
    } catch (requestError) {
      setBusy(false)
      setError(requestError instanceof Error ? requestError.message : 'Unable to sign in. Please try again.')
      return
    }
    setBusy(false)
    if (loginError) {
      setError('Unable to sign in. Check your credentials and confirm your email address.')
      return
    }
    await authorizeSession(data.session, 'candidate')
  }

  async function handleForgotPassword() {
    const email = document.querySelector('[name="identity"]')?.value?.trim()
    if (!email) {
      setError('Enter your email address first, then choose Forgot password.')
      return
    }
    if (!supabase) {
      setError('Connect Supabase to enable password recovery.')
      return
    }
    setBusy(true)
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}?reset=1`
    let resetError
    try {
      ({ error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo }))
    } catch (requestError) {
      setBusy(false)
      setError(requestError instanceof Error ? requestError.message : 'Unable to send a password reset email. Please try again.')
      return
    }
    setBusy(false)
    if (resetError) setError(resetError.message)
    else setNotice('If an account exists for that email, a password reset link will be sent.')
  }

  async function handleLogout() {
    if (supabase && session) {
      try {
        const { error: logoutError } = await supabase.auth.signOut()
        if (logoutError) {
          setError(`Could not sign out: ${logoutError.message}`)
          return
        }
      } catch (logoutError) {
        setError(`Could not sign out: ${logoutError instanceof Error ? logoutError.message : 'Please try again.'}`)
        return
      }
    }
    setSession(null)
    setProfile(null)
    setPreviewMode(false)
    setError('')
    if (role === 'admin') {
      setRole('candidate')
      window.location.hash = '#/employee/login'
    } else {
      // The next person starts on the first screen, not the last section used.
      window.location.hash = '#/login'
    }
  }

  if (previewMode || (session && profile && role === 'admin')) {
    const currentUser = previewMode
      ? { email: 'preview@rpsl.example', user_metadata: { full_name: 'Admin' } }
      : { ...session.user, user_metadata: { ...session.user.user_metadata, full_name: profile.full_name } }
    return <AdminDashboard user={currentUser} role={previewMode ? null : profile.role} previewMode={previewMode} onLogout={handleLogout} authError={error} />
  }

  if (session && profile && role === 'candidate') {
    return <CandidateDashboard user={session.user} onLogout={handleLogout} authError={error} />
  }

  return (
    <section className="auth">
      <video className="auth__video" src={terminalVideo} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
      <div className="auth__shade" />

      <div className="auth__copy">
        <p>RPSL careers portal</p>
        <h1>Your career.<br /><em>Your next voyage.</em></h1>
        <span>Candidate profiles, vessel vacancies and application updates in one secure workspace.</span>
      </div>

      <div className="auth__panel">
        <div className="auth__top">
          <div><p>{mode === 'login' ? 'Secure portal' : mode === 'reset' ? 'Account recovery' : 'Candidate registration'}</p><h2>{mode === 'login' ? 'Candidate Login' : mode === 'reset' ? 'Reset password' : 'Create profile'}</h2></div>
          <div className="auth__seal" aria-hidden="true">RPSL</div>
        </div>

        <form className="auth__form" onSubmit={handleSubmit} noValidate>
          {mode === 'register' && <>
            <label>Full name *<input required name="fullName" type="text" placeholder="Enter full name" autoComplete="name" /></label>
            <label>Phone number *<input required name="phone" type="tel" placeholder="+91 00000 00000" autoComplete="tel" /></label>
            <label>Candidate category<select name="category" defaultValue="GP Rating"><option>GP Rating</option><option>Open CDC</option><option>Deck</option><option>Engine</option></select></label>
            <label>Applying for<select name="vacancy_id" defaultValue=""><option value="">Register without a vacancy</option>{vacancies.map((vacancy) => <option value={vacancy.id} key={vacancy.id}>{vacancy.job_title}{vacancy.location ? ` · ${vacancy.location}` : ''}</option>)}</select></label>
          </>}
          {mode !== 'reset' && <label>Email address
            <input name={mode === 'register' ? 'email' : 'identity'} type="email" placeholder="you@example.com" autoComplete="email" />
          </label>}
          <label>{mode === 'reset' ? 'New password' : 'Password'}
            <span className="auth__password-field">
              <input name="password" type={showPassword ? 'text' : 'password'} placeholder={mode === 'register' || mode === 'reset' ? 'At least 8 characters' : 'Enter your password'} autoComplete={mode === 'register' || mode === 'reset' ? 'new-password' : 'current-password'} />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
            </span>
          </label>
          {mode === 'login' && <div className="auth__options"><label className="auth__remember"><input type="checkbox" name="remember" /><span>Keep me signed in on this device</span></label><button type="button" onClick={handleForgotPassword}>Forgot password?</button></div>}
          {error && <p className="auth__message is-error" role="alert">{error}</p>}
          {notice && <p className="auth__message" role="status">{notice}</p>}
          <button className="auth__submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in securely' : 'Create candidate profile'}<span><ArrowRight /></span></button>
        </form>

        {mode === 'login' && <p className="auth__register">RPSL employee, HR or admin? <a href="#/employee/login">Staff Login</a></p>}
        {mode === 'login' && <p className="auth__register">New to RPSL? <button type="button" onClick={() => { setMode('register'); setError(''); setNotice('') }}>Create a candidate profile</button></p>}
        {mode === 'register' && <p className="auth__register">Already registered? <button type="button" onClick={() => { setMode('login'); setError(''); setNotice('') }}>Return to sign in</button></p>}

        {mode === 'login' && <DemoLoginButton />}

        {!isSupabaseConfigured && mode === 'login' && (
          <div className="auth__preview-warning"><strong>Setup required for secure access</strong><span>Connect Supabase to sign in. The preview below contains sample records only.</span><button type="button" onClick={() => setPreviewMode(true)}>Preview admin dashboard</button></div>
        )}
      </div>
    </section>
  )
}
