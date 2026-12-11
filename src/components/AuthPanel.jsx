import { useEffect, useState } from 'react'
import { ArrowRight } from './icons.jsx'
import './AuthPanel.css'

const terminalVideo = `${import.meta.env.BASE_URL}ship-terminal.mp4`

const seedApplications = [
  { id: 'RPSL-2026-1048', name: 'Arjun Patel', email: 'arjun.patel@example.com', phone: '+91 98765 41028', category: 'GP Rating', position: 'GP Rating Trainee', location: 'Mumbai, IN', experience: 'Fresher', status: 'New', date: '11 Dec 2026', cdc: 'Pending' },
  { id: 'RPSL-2026-1047', name: 'Rohan Deshmukh', email: 'rohan.d@example.com', phone: '+91 98220 78134', category: 'Open CDC', position: 'Deck Rating', location: 'Goa, IN', experience: '18 months', status: 'Under Review', date: '10 Dec 2026', cdc: 'Verified' },
  { id: 'RPSL-2026-1046', name: 'Karthik Nair', email: 'karthik.nair@example.com', phone: '+91 97444 22910', category: 'Engine', position: 'Engine Rating', location: 'Kochi, IN', experience: '24 months', status: 'Shortlisted', date: '10 Dec 2026', cdc: 'Verified' },
  { id: 'RPSL-2026-1045', name: 'Sahil Khan', email: 'sahil.khan@example.com', phone: '+91 97691 60382', category: 'Deck', position: 'Able Seaman', location: 'Pune, IN', experience: '36 months', status: 'Interview', date: '09 Dec 2026', cdc: 'Verified' },
  { id: 'RPSL-2026-1044', name: 'Vikas Sharma', email: 'vikas.sharma@example.com', phone: '+91 99304 11872', category: 'Open CDC', position: 'Engine Cadet', location: 'Surat, IN', experience: '12 months', status: 'Under Review', date: '09 Dec 2026', cdc: 'Pending' },
  { id: 'RPSL-2026-1043', name: 'Mohammed Imran', email: 'm.imran@example.com', phone: '+91 99876 34521', category: 'GP Rating', position: 'GP Rating Trainee', location: 'Chennai, IN', experience: 'Fresher', status: 'New', date: '08 Dec 2026', cdc: 'Pending' },
]

function readApplications() {
  try {
    const saved = JSON.parse(localStorage.getItem('rpsl_applications') || '[]')
    const statuses = JSON.parse(localStorage.getItem('rpsl_application_statuses') || '{}')
    return [...saved, ...seedApplications].map((application) => (
      statuses[application.id] ? { ...application, status: statuses[application.id] } : application
    ))
  } catch {
    return seedApplications
  }
}

function Dashboard({ role, onLogout }) {
  const isAdmin = role === 'admin'
  const [applications, setApplications] = useState(readApplications)
  const [section, setSection] = useState(isAdmin ? 'Candidates' : 'Overview')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    if (!isAdmin) return
    const syncApplications = () => setApplications(readApplications())
    window.addEventListener('storage', syncApplications)
    return () => window.removeEventListener('storage', syncApplications)
  }, [isAdmin])

  const filteredApplications = applications.filter((application) => {
    const matchesSearch = `${application.name} ${application.id} ${application.category} ${application.email}`
      .toLowerCase()
      .includes(search.toLowerCase())
    return matchesSearch && (statusFilter === 'All' || application.status === statusFilter)
  })

  function updateStatus(id, status) {
    setApplications((current) => current.map((application) => (
      application.id === id ? { ...application, status } : application
    )))
    try {
      const statuses = JSON.parse(localStorage.getItem('rpsl_application_statuses') || '{}')
      localStorage.setItem('rpsl_application_statuses', JSON.stringify({ ...statuses, [id]: status }))
    } catch {
      // Status remains available for the current dashboard session.
    }
  }

  const cards = isAdmin
    ? [
        { value: String(applications.length).padStart(2, '0'), label: 'Total applications', trend: 'All candidate submissions' },
        { value: String(applications.filter((item) => item.status === 'New').length).padStart(2, '0'), label: 'New applications', trend: 'Awaiting first review' },
        { value: String(applications.filter((item) => item.status === 'Interview').length).padStart(2, '0'), label: 'Interviews', trend: 'Scheduled candidates' },
      ]
    : [
        { value: '03', label: 'Applications', trend: '1 in review' },
        { value: '02', label: 'Profile updates', trend: 'Last 3 days' },
        { value: '01', label: 'Interview invite', trend: 'Action required' },
      ]

  if (!isAdmin) {
    return (
      <div className="dashboard">
        <aside className="dashboard__rail">
          <div className="dashboard__brand"><span>R</span><strong>RPSL Portal</strong></div>
          <nav aria-label="Candidate dashboard">
            <button className="is-active" type="button">Overview</button>
            <button type="button">My applications</button>
            <button type="button">Find vacancies</button>
            <button type="button">Documents</button>
          </nav>
          <button className="dashboard__logout" type="button" onClick={onLogout}>Sign out</button>
        </aside>
        <main className="dashboard__main">
          <header className="dashboard__header">
            <div><p>Candidate workspace</p><h1>Welcome back, Candidate</h1></div>
            <div className="dashboard__avatar">CA</div>
          </header>
          <div className="dashboard__cards">
            {cards.map((card, index) => (
              <article key={card.label} style={{ '--delay': `${index * 90}ms` }}>
                <p>{card.label}</p><strong>{card.value}</strong><span>{card.trend}</span>
              </article>
            ))}
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="dashboard">
      <aside className="dashboard__rail">
        <div className="dashboard__brand"><span>R</span><strong>RPSL Portal</strong></div>
        <nav aria-label="Admin dashboard">
          {['Overview', 'Candidates', 'Vacancies', 'Reports'].map((item) => (
            <button
              key={item}
              className={section === item ? 'is-active' : ''}
              type="button"
              onClick={() => setSection(item)}
            >
              {item}
            </button>
          ))}
        </nav>
        <button className="dashboard__logout" type="button" onClick={onLogout}>Sign out</button>
      </aside>

      <main className="dashboard__main">
        <header className="dashboard__header">
          <div>
            <p>Administration workspace</p>
            <h1>{section === 'Candidates' ? 'Candidate applications' : section === 'Overview' ? 'Recruitment overview' : section}</h1>
          </div>
          <div className="dashboard__header-actions">
            <button className="dashboard__notification" type="button" aria-label="Notifications">3</button>
            <div className="dashboard__avatar">AD</div>
          </div>
        </header>

        {section === 'Overview' && (
          <>
            <div className="dashboard__cards">
              {cards.map((card, index) => (
                <article key={card.label} style={{ '--delay': `${index * 90}ms` }}>
                  <p>{card.label}</p><strong>{card.value}</strong><span>{card.trend}</span>
                </article>
              ))}
            </div>
            <div className="dashboard__grid">
              <section className="dashboard__activity">
                <div className="dashboard__section-title"><h2>Recent applications</h2><button type="button" onClick={() => setSection('Candidates')}>View all</button></div>
                {applications.slice(0, 4).map((application) => (
                  <button className="activity-row" type="button" key={application.id} onClick={() => { setSection('Candidates'); setSelected(application) }}>
                    <span className="activity-row__mark">{application.category.slice(0, 2).toUpperCase()}</span>
                    <div><strong>{application.name}</strong><p>{application.position} · {application.location}</p></div>
                    <b>{application.status}</b>
                  </button>
                ))}
              </section>
              <section className="dashboard__progress">
                <p>Hiring pipeline</p>
                <div className="progress-ring" style={{ '--progress': '72%' }}><strong>72%</strong></div>
                <span>10 of 14 positions covered</span>
              </section>
            </div>
          </>
        )}

        {section === 'Candidates' && (
          <section className="candidate-panel">
            <div className="candidate-toolbar">
              <label className="candidate-search">
                <span>Search</span>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, ID, role or email" />
              </label>
              <label className="candidate-filter">
                <span>Status</span>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  {['All', 'New', 'Under Review', 'Shortlisted', 'Interview', 'Approved', 'Rejected'].map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
            </div>
            <div className="candidate-table-wrap">
              <table className="candidate-table">
                <thead><tr><th>Candidate</th><th>Role</th><th>Experience</th><th>CDC</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {filteredApplications.map((application) => (
                    <tr key={application.id} onClick={() => setSelected(application)}>
                      <td><div className="candidate-person"><span>{application.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><strong>{application.name}</strong><small>{application.id}</small></div></div></td>
                      <td><strong>{application.position}</strong><small>{application.location}</small></td>
                      <td>{application.experience}</td>
                      <td><span className={`cdc-status ${application.cdc === 'Verified' ? 'is-verified' : ''}`}>{application.cdc}</span></td>
                      <td><span className={`application-status status-${application.status.toLowerCase().replaceAll(' ', '-')}`}>{application.status}</span></td>
                      <td>{application.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredApplications.length === 0 && <p className="candidate-empty">No candidate applications match this search.</p>}
            </div>
          </section>
        )}

        {section !== 'Overview' && section !== 'Candidates' && (
          <section className="dashboard__placeholder">
            <p>{section} workspace</p>
            <h2>Manage {section.toLowerCase()} from this section.</h2>
          </section>
        )}
      </main>

      {selected && (
        <div className="candidate-drawer" role="dialog" aria-label={`Candidate ${selected.name}`}>
          <button className="candidate-drawer__backdrop" type="button" aria-label="Close candidate details" onClick={() => setSelected(null)} />
          <aside>
            <header><div><p>Candidate profile</p><h2>{selected.name}</h2></div><button type="button" onClick={() => setSelected(null)}>Close</button></header>
            <div className="candidate-drawer__profile"><span>{selected.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><strong>{selected.position}</strong><p>{selected.location}</p></div></div>
            <dl>
              <div><dt>Application ID</dt><dd>{selected.id}</dd></div>
              <div><dt>Email</dt><dd>{selected.email}</dd></div>
              <div><dt>Phone</dt><dd>{selected.phone}</dd></div>
              <div><dt>Experience</dt><dd>{selected.experience}</dd></div>
              <div><dt>CDC status</dt><dd>{selected.cdc}</dd></div>
            </dl>
            <label className="candidate-drawer__status">Application status
              <select value={selected.status} onChange={(event) => { updateStatus(selected.id, event.target.value); setSelected({ ...selected, status: event.target.value }) }}>
                {['New', 'Under Review', 'Shortlisted', 'Interview', 'Approved', 'Rejected'].map((status) => <option key={status}>{status}</option>)}
              </select>
            </label>
          </aside>
        </div>
      )}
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

    const categoryLabels = {
      'gp-rating': 'GP Rating',
      'open-cdc': 'Open CDC',
      deck: 'Deck',
      engine: 'Engine',
    }
    const category = String(form.get('category') || 'gp-rating')
    const fullName = String(form.get('fullName') || '').trim()
    const email = String(form.get('email') || '').trim()
    const phone = String(form.get('phone') || '').trim()
    const application = {
      id: `RPSL-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
      name: fullName,
      email,
      phone,
      category: categoryLabels[category] || category,
      position: category === 'gp-rating' ? 'GP Rating Trainee' : category === 'open-cdc' ? 'Open CDC Candidate' : `${categoryLabels[category]} Crew`,
      location: 'India',
      experience: 'Not specified',
      status: 'New',
      date: new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date()),
      cdc: 'Pending',
    }

    try {
      const saved = JSON.parse(localStorage.getItem('rpsl_applications') || '[]')
      localStorage.setItem('rpsl_applications', JSON.stringify([application, ...saved]))
      window.dispatchEvent(new Event('storage'))
    } catch {
      setError('Could not save the candidate profile in this browser.')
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
