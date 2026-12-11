import { useEffect, useState } from 'react'
import { ArrowRight } from './icons.jsx'
import './AuthPanel.css'

const terminalVideo = `${import.meta.env.BASE_URL}ship-terminal.mp4`

function Dashboard({ role, onLogout }) {
  const isAdmin = role === 'admin'
  const cards = isAdmin
    ? [
        { value: '128', label: 'Active candidates', trend: '+12 this week' },
        { value: '14', label: 'Open vacancies', trend: '4 urgent roles' },
        { value: '36', label: 'Applications', trend: '8 awaiting review' },
      ]
    : [
        { value: '03', label: 'Applications', trend: '1 in review' },
        { value: '02', label: 'Profile updates', trend: 'Last 3 days' },
        { value: '01', label: 'Interview invite', trend: 'Action required' },
      ]

  return (
    <div className="dashboard">
      <aside className="dashboard__rail">
        <div className="dashboard__brand"><span>R</span><strong>RPSL Portal</strong></div>
        <nav aria-label="Dashboard">
          <button className="is-active" type="button">Overview</button>
          <button type="button">{isAdmin ? 'Candidates' : 'My applications'}</button>
          <button type="button">{isAdmin ? 'Vacancies' : 'Find vacancies'}</button>
          <button type="button">{isAdmin ? 'Reports' : 'Documents'}</button>
        </nav>
        <button className="dashboard__logout" type="button" onClick={onLogout}>Sign out</button>
      </aside>

      <main className="dashboard__main">
        <header className="dashboard__header">
          <div>
            <p>{isAdmin ? 'Administration workspace' : 'Candidate workspace'}</p>
            <h1>{isAdmin ? 'Recruitment overview' : 'Welcome back, Candidate'}</h1>
          </div>
          <div className="dashboard__avatar">{isAdmin ? 'AD' : 'CA'}</div>
        </header>

        <div className="dashboard__cards">
          {cards.map((card, index) => (
            <article key={card.label} style={{ '--delay': `${index * 90}ms` }}>
              <p>{card.label}</p>
              <strong>{card.value}</strong>
              <span>{card.trend}</span>
            </article>
          ))}
        </div>

        <div className="dashboard__grid">
          <section className="dashboard__activity">
            <div className="dashboard__section-title">
              <h2>{isAdmin ? 'Recent applications' : 'Recent activity'}</h2>
              <button type="button">View all</button>
            </div>
            <div className="activity-row">
              <span className="activity-row__mark">GP</span>
              <div><strong>{isAdmin ? 'GP Rating application' : 'GP Rating application'}</strong><p>{isAdmin ? 'Mumbai, IN · Submitted today' : 'Application under review'}</p></div>
              <b>New</b>
            </div>
            <div className="activity-row">
              <span className="activity-row__mark">CDC</span>
              <div><strong>{isAdmin ? 'Open CDC candidates' : 'CDC document review'}</strong><p>{isAdmin ? '12 profiles require review' : 'CDC status: verified'}</p></div>
              <b>Active</b>
            </div>
          </section>

          <section className="dashboard__progress">
            <p>{isAdmin ? 'Vacancy coverage' : 'Profile strength'}</p>
            <div className="progress-ring" style={{ '--progress': isAdmin ? '72%' : '84%' }}>
              <strong>{isAdmin ? '72%' : '84%'}</strong>
            </div>
            <span>{isAdmin ? '10 of 14 positions covered' : 'Complete document verification'}</span>
          </section>
        </div>
      </main>
    </div>
  )
}

export default function AuthPanel() {
  const [role, setRole] = useState('candidate')
  const [mode, setMode] = useState('login')
  const [signedIn, setSignedIn] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    setError('')
    setNotice('')
    setSignedIn(false)
  }, [role])

  function handleSubmit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const identity = String(form.get('identity') || '').trim()
    const password = String(form.get('password') || '')

    if (!identity || !password) {
      setError('Enter your credentials to continue.')
      setNotice('')
      return
    }

    if (mode === 'login') {
      setError('')
      setNotice('')
      setSignedIn(true)
      return
    }

    const required = ['fullName', 'email', 'phone', 'password']
    if (required.some((field) => !String(form.get(field) || '').trim())) {
      setError('Complete all required details to create your profile.')
      setNotice('')
      return
    }

    setError('')
    setNotice('Candidate profile created successfully.')
    setMode('login')
  }

  if (signedIn) {
    return (
      <section className="auth auth--dashboard" id="main">
        <video className="auth__video" src={terminalVideo} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
        <div className="auth__shade" />
        <Dashboard role={role} onLogout={() => setSignedIn(false)} />
      </section>
    )
  }

  return (
    <section className="auth" id="main">
      <video
        className="auth__video"
        src={terminalVideo}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <div className="auth__shade" />

      <div className="auth__copy">
        <p>RPSL careers portal</p>
        <h1>Your career.<br /><em>Your next voyage.</em></h1>
        <span>Candidate profiles, vessel vacancies and application updates in one secure workspace.</span>
      </div>

      <div className="auth__panel">
        <div className="auth__top">
          <div>
            <p>{mode === 'login' ? 'Secure portal' : 'Candidate registration'}</p>
            <h2>{mode === 'login' ? 'Sign in' : 'Create profile'}</h2>
          </div>
          <div className="auth__seal" aria-hidden="true">RPSL</div>
        </div>

        {mode === 'login' && (
        <div className="auth__tabs" role="tablist" aria-label="Sign in type">
          <button
            type="button"
            role="tab"
            aria-selected={role === 'candidate'}
            className={role === 'candidate' ? 'is-active' : ''}
            onClick={() => setRole('candidate')}
          >
            Candidate
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={role === 'admin'}
            className={role === 'admin' ? 'is-active' : ''}
            onClick={() => setRole('admin')}
          >
            Admin
          </button>
        </div>
        )}

        <form className="auth__form" onSubmit={handleSubmit} noValidate>
          {mode === 'register' && (
            <>
              <label>
                Full name *
                <input name="fullName" type="text" placeholder="Enter full name" autoComplete="name" />
              </label>
              <label>
                Phone number *
                <input name="phone" type="tel" placeholder="+91 00000 00000" autoComplete="tel" />
              </label>
              <label>
                Candidate category
                <select name="category" defaultValue="gp-rating">
                  <option value="gp-rating">GP Rating</option>
                  <option value="open-cdc">Open CDC</option>
                  <option value="deck">Deck crew</option>
                  <option value="engine">Engine crew</option>
                </select>
              </label>
            </>
          )}
          <label>
            {role === 'candidate' || mode === 'register' ? 'Email or candidate ID' : 'Admin email'}
            <input
              name={mode === 'register' ? 'email' : 'identity'}
              type={role === 'candidate' || mode === 'register' ? 'text' : 'email'}
              placeholder={role === 'candidate' || mode === 'register' ? 'candidate@email.com or RPSL ID' : 'name@rpsl.com'}
              autoComplete={role === 'candidate' || mode === 'register' ? 'username' : 'email'}
            />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              placeholder="Enter your password"
              autoComplete={role === 'candidate' ? 'current-password' : 'current-password'}
            />
          </label>

          {mode === 'login' && (
            <div className="auth__options">
              <label className="auth__remember">
                <input type="checkbox" name="remember" />
                <span>Keep me signed in</span>
              </label>
              <button type="button">Forgot password?</button>
            </div>
          )}

          {error && <p className="auth__message is-error" role="alert">{error}</p>}
          {notice && <p className="auth__message" role="status">{notice}</p>}

          <button className="auth__submit" type="submit">
            {mode === 'login' ? 'Sign in securely' : 'Create candidate profile'}
            <span><ArrowRight /></span>
          </button>
        </form>

        {role === 'candidate' && mode === 'login' && (
          <p className="auth__register">
            New to RPSL? <button type="button" onClick={() => setMode('register')}>Create a candidate profile</button>
          </p>
        )}
        {mode === 'register' && (
          <p className="auth__register">
            Already registered? <button type="button" onClick={() => setMode('login')}>Return to sign in</button>
          </p>
        )}
      </div>
    </section>
  )
}
