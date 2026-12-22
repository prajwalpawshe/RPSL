import { useEffect, useState } from 'react'
import { ArrowRight } from './icons.jsx'
import AdminDashboard from './AdminDashboard.jsx'
import { isSupabaseConfigured, setAuthPersistence, supabase } from '../lib/supabase.js'
import './AuthPanel.css'

const terminalVideo = `${import.meta.env.BASE_URL}ship-terminal.mp4`
const staffRoles = ['super_admin', 'admin', 'company_admin', 'hr_admin', 'hr_manager', 'recruitment_executive', 'document_verification_executive', 'viewer']

function isRecoveryLink() {
  return new URLSearchParams(window.location.search).has('reset')
    || window.location.hash.toLowerCase().includes('type=recovery')
}

function CandidateWorkspace({ user, onLogout, authError }) {
  const [candidate, setCandidate] = useState(null)
  const [form, setForm] = useState(null)
  const [applications, setApplications] = useState([])
  const [activeTab, setActiveTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [applicationError, setApplicationError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true

    async function loadWorkspace() {
      const { data, error: candidateError } = await supabase
        .from('candidates')
        .select('id,candidate_code,full_name,father_name,mother_name,date_of_birth,gender,mobile,alternate_mobile,email,address,city,state,pin_code,qualification,experience_months,skills,category')
        .eq('profile_id', user.id)
        .maybeSingle()
      if (!active) return
      if (candidateError || !data) {
        setError(candidateError?.message || 'Your candidate profile could not be found. Contact RPSL support.')
        setLoading(false)
        return
      }

      setCandidate(data)
      setForm({
        ...data,
        experience_months: data.experience_months ?? '',
        skills: (data.skills || []).join(', '),
      })

      const { data: applicationData, error: applicationsError } = await supabase.rpc('get_my_applications')
      if (!active) return
      if (applicationsError) setApplicationError(`Unable to load applications: ${applicationsError.message}`)
      else setApplications(applicationData || [])
      setLoading(false)
    }

    loadWorkspace().catch((loadError) => {
      if (!active) return
      setError(`Unable to load your candidate workspace: ${loadError.message}`)
      setLoading(false)
    })

    return () => { active = false }
  }, [user.id])

  async function saveProfile(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!form.full_name.trim() || !form.mobile.trim()) {
      setError('Full name and mobile number are required.')
      return
    }

    const experienceMonths = form.experience_months === '' ? null : Number(form.experience_months)
    if (experienceMonths !== null && (!Number.isInteger(experienceMonths) || experienceMonths < 0)) {
      setError('Enter experience as a non-negative whole number of months.')
      return
    }

    setSaving(true)
    try {
      const { error: saveError } = await supabase.rpc('update_my_candidate_profile', {
        p_full_name: form.full_name.trim(),
        p_father_name: form.father_name || null,
        p_mother_name: form.mother_name || null,
        p_date_of_birth: form.date_of_birth || null,
        p_gender: form.gender || null,
        p_mobile: form.mobile.trim(),
        p_alternate_mobile: form.alternate_mobile || null,
        p_address: form.address || null,
        p_city: form.city || null,
        p_state: form.state || null,
        p_pin_code: form.pin_code || null,
        p_qualification: form.qualification || null,
        p_experience_months: experienceMonths,
        p_skills: form.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
        p_category: form.category || null,
      })
      if (saveError) {
        setError(`Could not save your profile: ${saveError.message}`)
        return
      }

      const { data, error: reloadError } = await supabase
        .from('candidates')
        .select('id,candidate_code,full_name,father_name,mother_name,date_of_birth,gender,mobile,alternate_mobile,email,address,city,state,pin_code,qualification,experience_months,skills,category')
        .eq('profile_id', user.id)
        .maybeSingle()
      if (reloadError || !data) {
        setError(reloadError?.message || 'Profile saved, but it could not be reloaded.')
        return
      }
      setCandidate(data)
      setForm({
        ...data,
        experience_months: data.experience_months ?? '',
        skills: (data.skills || []).join(', '),
      })
      setNotice('Your profile has been saved.')
    } catch (saveError) {
      setError(`Could not save your profile: ${saveError.message}`)
    } finally {
      setSaving(false)
    }
  }

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  const displayName = candidate?.full_name || user.user_metadata?.full_name || user.email
  const completeFields = candidate
    ? [candidate.full_name, candidate.mobile, candidate.date_of_birth, candidate.address, candidate.qualification]
    : []
  const completion = completeFields.length
    ? Math.round((completeFields.filter(Boolean).length / completeFields.length) * 100)
    : 0

  return (
    <section className="candidate-workspace">
      <header className="candidate-workspace__topbar">
        <a className="candidate-workspace__brand" href="#/home"><span>R</span><strong>RPSL <small>Candidate portal</small></strong></a>
        <div className="candidate-workspace__account"><span>{user.email}</span><button type="button" onClick={onLogout}>Sign out</button></div>
      </header>
      <main className="candidate-workspace__main">
        <div className="candidate-workspace__heading">
          <div><p>Candidate workspace</p><h1>Welcome, {displayName}</h1><span>Manage your profile and follow your application progress.</span></div>
          {candidate?.candidate_code && <span className="candidate-workspace__code">{candidate.candidate_code}</span>}
        </div>
        <nav className="candidate-workspace__tabs" aria-label="Candidate sections">
          {[
            ['overview', 'Overview'],
            ['profile', 'My profile'],
            ['applications', 'My applications'],
          ].map(([tab, label]) => (
            <button type="button" key={tab} className={activeTab === tab ? 'is-active' : ''} aria-current={activeTab === tab ? 'page' : undefined} onClick={() => { setActiveTab(tab); setError(''); setNotice('') }}>
              {label}
            </button>
          ))}
        </nav>

        {(authError || error) && <p className="candidate-workspace__message is-error" role="alert">{authError || error}</p>}
        {notice && <p className="candidate-workspace__message" role="status">{notice}</p>}
        {loading ? <p className="candidate-workspace__loading">Loading your secure candidate workspace…</p> : candidate && <>
          {activeTab === 'overview' && <section className="candidate-workspace__overview">
            <article className="candidate-workspace__card candidate-workspace__completion">
              <p>Profile completion</p><strong>{completion}%</strong>
              <div aria-label={`Profile ${completion}% complete`}><span style={{ width: `${completion}%` }} /></div>
              <small>{completion === 100 ? 'Your key profile details are complete.' : 'Complete your profile so the recruitment team can review your application.'}</small>
              <button type="button" onClick={() => setActiveTab('profile')}>Update profile</button>
            </article>
            <article className="candidate-workspace__card">
              <p>Applications</p><strong>{applications.length}</strong><small>Applications linked to your account</small>
              <button type="button" onClick={() => setActiveTab('applications')}>View applications</button>
            </article>
            <article className="candidate-workspace__card candidate-workspace__welcome">
              <p>Your RPSL account</p><h2>{candidate.category || 'Candidate'}</h2>
              <span>{candidate.email || user.email}</span>
              <small>Keep your contact details and qualifications up to date.</small>
            </article>
            <section className="candidate-workspace__card candidate-workspace__recent">
              <div className="candidate-workspace__section-heading"><div><p>Latest activity</p><h2>Application progress</h2></div><button type="button" onClick={() => setActiveTab('applications')}>See all</button></div>
              {applicationError && <p className="candidate-workspace__inline-error" role="alert">{applicationError}</p>}
              {applications.length ? applications.slice(0, 3).map((application) => (
                <article className="candidate-workspace__application" key={application.application_id}>
                  <span className="candidate-workspace__application-mark">R</span>
                  <div><strong>{application.job_title}</strong><small>{application.location || 'Location to be confirmed'} · Applied {new Date(application.applied_at).toLocaleDateString()}</small></div>
                  <b>{application.status}</b>
                </article>
              )) : <p className="candidate-workspace__empty">No applications yet. Open vacancies will appear here after you apply.</p>}
            </section>
          </section>}

          {activeTab === 'profile' && form && <section className="candidate-workspace__card candidate-workspace__profile">
            <div className="candidate-workspace__section-heading"><div><p>Personal information</p><h2>My profile</h2></div><span>Fields marked * are required</span></div>
            <form onSubmit={saveProfile}>
              <div className="candidate-workspace__form-grid">
                <label>Full name *<input name="full_name" value={form.full_name || ''} onChange={updateField} required autoComplete="name" /></label>
                <label>Email address<input value={candidate.email || user.email || ''} readOnly /></label>
                <label>Mobile number *<input name="mobile" type="tel" value={form.mobile || ''} onChange={updateField} required autoComplete="tel" /></label>
                <label>Alternate phone<input name="alternate_mobile" type="tel" value={form.alternate_mobile || ''} onChange={updateField} /></label>
                <label>Father's name<input name="father_name" value={form.father_name || ''} onChange={updateField} /></label>
                <label>Mother's name<input name="mother_name" value={form.mother_name || ''} onChange={updateField} /></label>
                <label>Date of birth<input name="date_of_birth" type="date" value={form.date_of_birth || ''} onChange={updateField} /></label>
                <label>Gender<select name="gender" value={form.gender || ''} onChange={updateField}><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></label>
                <label>Candidate category<select name="category" value={form.category || 'GP Rating'} onChange={updateField}><option>GP Rating</option><option>Open CDC</option><option>Deck</option><option>Engine</option></select></label>
                <label>Highest qualification<input name="qualification" value={form.qualification || ''} onChange={updateField} /></label>
                <label>Experience (months)<input name="experience_months" type="number" min="0" step="1" value={form.experience_months} onChange={updateField} /></label>
                <label>Skills (separate with commas)<input name="skills" value={form.skills || ''} onChange={updateField} placeholder="Navigation, safety, engine operations" /></label>
                <label className="candidate-workspace__wide-field">Address<input name="address" value={form.address || ''} onChange={updateField} autoComplete="street-address" /></label>
                <label>City<input name="city" value={form.city || ''} onChange={updateField} autoComplete="address-level2" /></label>
                <label>State<input name="state" value={form.state || ''} onChange={updateField} autoComplete="address-level1" /></label>
                <label>PIN code<input name="pin_code" value={form.pin_code || ''} onChange={updateField} autoComplete="postal-code" /></label>
              </div>
              <div className="candidate-workspace__form-actions"><span>Your contact email is managed through your sign-in account.</span><button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button></div>
            </form>
          </section>}

          {activeTab === 'applications' && <section className="candidate-workspace__card candidate-workspace__applications">
            <div className="candidate-workspace__section-heading"><div><p>Recruitment updates</p><h2>My applications</h2></div></div>
            {applicationError && <p className="candidate-workspace__inline-error" role="alert">{applicationError}</p>}
            {applications.length ? applications.map((application) => (
              <article className="candidate-workspace__application" key={application.application_id}>
                <span className="candidate-workspace__application-mark">R</span>
                <div><strong>{application.job_title}</strong><small>{application.location || 'Location to be confirmed'} · Applied {new Date(application.applied_at).toLocaleDateString()}</small></div>
                <b>{application.status}</b>
              </article>
            )) : <p className="candidate-workspace__empty">You have no applications yet. When you apply for an open vacancy, its status will appear here.</p>}
          </section>}
        </>}
      </main>
    </section>
  )
}

export default function PortalAuth() {
  const [role, setRole] = useState('candidate')
  const [mode, setMode] = useState(isRecoveryLink() ? 'reset' : 'login')
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [previewMode, setPreviewMode] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [vacancies, setVacancies] = useState([])

  useEffect(() => {
    if (!supabase || isRecoveryLink()) return undefined
    let active = true
    supabase.auth.getSession()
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
      return rejectSession('Office employees sign in with the Employee login button.', isActive)
    }
    if ((requestedRole === 'admin' && !isStaff) || (requestedRole === 'candidate' && data.role !== 'candidate')) {
      return rejectSession('This account does not have permission to access that portal.', isActive)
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
            data: {
              full_name: fullName,
              mobile,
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
        setNotice('Your profile is registered. Check your email to confirm the account before signing in.')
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
    await authorizeSession(data.session, role)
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
  }

  if (previewMode || (session && profile && role === 'admin')) {
    const currentUser = previewMode
      ? { email: 'preview@rpsl.example', user_metadata: { full_name: 'Admin' } }
      : { ...session.user, user_metadata: { ...session.user.user_metadata, full_name: profile.full_name } }
    return <AdminDashboard user={currentUser} role={previewMode ? null : profile.role} previewMode={previewMode} onLogout={handleLogout} authError={error} />
  }

  if (session && profile && role === 'candidate') {
    return <CandidateWorkspace user={session.user} onLogout={handleLogout} authError={error} />
  }

  return (
    <section className="auth" id="main">
      <video className="auth__video" src={terminalVideo} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
      <div className="auth__shade" />

      <div className="auth__copy">
        <p>RPSL careers portal</p>
        <h1>Your career.<br /><em>Your next voyage.</em></h1>
        <span>Candidate profiles, vessel vacancies and application updates in one secure workspace.</span>
      </div>

      <div className="auth__panel">
        <div className="auth__top">
          <div><p>{mode === 'login' ? 'Secure portal' : mode === 'reset' ? 'Account recovery' : 'Candidate registration'}</p><h2>{mode === 'login' ? 'Sign in' : mode === 'reset' ? 'Reset password' : 'Create profile'}</h2></div>
          <div className="auth__seal" aria-hidden="true">RPSL</div>
        </div>

        {mode === 'login' && (
          <div className="auth__tabs" role="tablist" aria-label="Sign in type">
            <button type="button" role="tab" aria-selected={role === 'candidate'} className={role === 'candidate' ? 'is-active' : ''} onClick={() => { setRole('candidate'); setError(''); setNotice('') }}>Candidate</button>
            <button type="button" role="tab" aria-selected={role === 'admin'} className={role === 'admin' ? 'is-active' : ''} onClick={() => { setRole('admin'); setError(''); setNotice('') }}>Admin</button>
          </div>
        )}

        <form className="auth__form" onSubmit={handleSubmit} noValidate>
          {mode === 'register' && <>
            <label>Full name *<input required name="fullName" type="text" placeholder="Enter full name" autoComplete="name" /></label>
            <label>Phone number *<input required name="phone" type="tel" placeholder="+91 00000 00000" autoComplete="tel" /></label>
            <label>Candidate category<select name="category" defaultValue="GP Rating"><option>GP Rating</option><option>Open CDC</option><option>Deck</option><option>Engine</option></select></label>
            <label>Applying for<select name="vacancy_id" defaultValue=""><option value="">Register without a vacancy</option>{vacancies.map((vacancy) => <option value={vacancy.id} key={vacancy.id}>{vacancy.job_title}{vacancy.location ? ` · ${vacancy.location}` : ''}</option>)}</select></label>
          </>}
          {mode !== 'reset' && <label>{mode === 'register' || role === 'candidate' ? 'Email address' : 'Admin email'}
            <input name={mode === 'register' ? 'email' : 'identity'} type="email" placeholder={role === 'admin' ? 'admin@rpsl.com' : 'you@example.com'} autoComplete="email" />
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

        {role === 'candidate' && mode === 'login' && <p className="auth__register">New to RPSL? <button type="button" onClick={() => { setMode('register'); setError(''); setNotice('') }}>Create a candidate profile</button></p>}
        {mode === 'register' && <p className="auth__register">Already registered? <button type="button" onClick={() => { setMode('login'); setError(''); setNotice('') }}>Return to sign in</button></p>}

        {!isSupabaseConfigured && mode === 'login' && role === 'admin' && (
          <div className="auth__preview-warning"><strong>Setup required for secure access</strong><span>Connect Supabase to sign in. The preview below contains sample records only.</span><button type="button" onClick={() => setPreviewMode(true)}>Preview admin dashboard</button></div>
        )}
      </div>
    </section>
  )
}
