import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Close, Logo, Menu } from '../icons.jsx'
import { supabase } from '../../lib/supabase.js'
import BottomTabs, { TabIcon } from '../BottomTabs.jsx'
import PhoneVerify from './PhoneVerify.jsx'
import { toE164, verifiedPhoneOf } from '../../lib/phone.js'
import './CandidateDashboard.css'
import Accent from '../Accent.jsx'
import ShipLoader from '../loader/ShipLoader.jsx'
import { useBackClose, useHashSection } from '../../lib/history.js'
import SeafarerForm from '../seafarer/SeafarerForm.jsx'
import LiveSelfie from '../seafarer/LiveSelfie.jsx'
import ProgressTracker from '../seafarer/ProgressTracker.jsx'
import VacancyFilters from '../seafarer/VacancyFilters.jsx'
import { SEAFARER_DOCUMENTS, expiryState, filterVacancies, seafarerEnabled, audienceOf, audienceText, selectVacancies } from '../../lib/seafarer.js'

const BUCKET = 'candidate-private'
const PROFILE_COLUMNS = 'id,candidate_code,full_name,father_name,mother_name,date_of_birth,gender,mobile,alternate_mobile,email,address,city,state,pin_code,qualification,experience_months,skills,category'
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const CV_TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
const DOCUMENT_CATEGORIES = ['Passport', 'Educational Certificate', 'Experience Certificate', 'Address Proof', 'Aadhaar Card', 'PAN Card', 'Voter ID', 'Other']
const SECTIONS = [
  ['home', 'Home'],
  ['profile', 'My profile'],
  ['vacancies', 'Vacancies'],
  ['applications', 'My applications'],
  ['documents', 'My documents'],
]

const SECTION_KEYS = SECTIONS.map(([key]) => key)

const UPLOADS = {
  photo: { table: 'candidate_photos', folder: 'photos', types: IMAGE_TYPES, maxMb: 10 },
  cv: { table: 'candidate_cvs', folder: 'cv', types: CV_TYPES, maxMb: 20 },
  document: { table: 'candidate_documents', folder: 'documents', types: ['application/pdf', ...IMAGE_TYPES], maxMb: 20 },
}

const formatDate = (value) => (value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const toForm = (data) => ({ ...data, experience_months: data.experience_months ?? '', skills: (data.skills || []).join(', ') })
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'R'

// Vacancies and applications are matched on role and location.
const roleKey = (item) => `${item.job_title}|${item.location || ''}`

// Amber while RPSL is working on it, green once approved, red if rejected.
function statusTone(status) {
  if (['Under Review', 'Documents Pending', 'Interview Scheduled', 'On Hold'].includes(status)) return 'is-pending'
  if (['Documents Verified', 'Shortlisted', 'Selected'].includes(status)) return 'is-verified'
  return status === 'Rejected' ? 'is-rejected' : ''
}

function Avatar({ url, name, className }) {
  return url
    ? <img className={`cd-avatar ${className}`} src={url} alt="" />
    : <span className={`cd-avatar ${className}`} aria-hidden="true">{initials(name)}</span>
}

function ApplicationList({ applications, empty }) {
  if (!applications.length) return <p className="cd-empty">{empty}</p>
  return applications.map((application) => (
    <article className="cd-row sf-application" key={application.application_id}>
      <div className="sf-application__head">
        <div><strong>{application.job_title}</strong><small>{application.location || 'Location to be confirmed'} · Applied {formatDate(application.applied_at)}</small></div>
        <b className={`cd-pill ${statusTone(application.status)}`}>{application.status}</b>
      </div>
      <ProgressTracker status={application.status} />
    </article>
  ))
}

export default function CandidateDashboard({ user, onLogout, authError }) {
  const [verifiedPhone, setVerifiedPhone] = useState(() => verifiedPhoneOf(user))
  const [newPhone, setNewPhone] = useState('')
  const [candidate, setCandidate] = useState(null)
  const [form, setForm] = useState(null)
  const [applications, setApplications] = useState([])
  const [alerts, setAlerts] = useState([])
  const [vacancies, setVacancies] = useState([])
  const [filters, setFilters] = useState({})
  const [seafarer, setSeafarer] = useState(false)
  const [files, setFiles] = useState({ documents: [], cv: null, photo: null })
  const [photoUrl, setPhotoUrl] = useState('')
  const [section, setSection] = useHashSection(SECTION_KEYS, 'login')
  const [shownSection, setShownSection] = useState(section)
  const [menuOpen, setMenuOpen] = useState(false)
  useBackClose(menuOpen, () => setMenuOpen(false))
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Old messages do not follow to another section, including by the Back button.
  if (shownSection !== section) {
    setShownSection(section)
    setError('')
    setNotice('')
  }

  const loadApplications = useCallback(async () => {
    const { data, error: loadError } = await supabase.rpc('get_my_applications')
    if (loadError) setError(`Unable to load applications: ${loadError.message}`)
    else setApplications(data || [])
  }, [])

  const loadFiles = useCallback(async (candidateId) => {
    const [documents, cv, photo] = await Promise.all([
      // An older database has no expiry date yet.
      (async () => {
        const columns = 'id,category,file_name,storage_path,verification_status,verification_remarks,uploaded_at'
        const read = (list) => supabase.from('candidate_documents').select(list).eq('candidate_id', candidateId).order('uploaded_at', { ascending: false })
        const full = await read(`${columns},expiry_date`)
        return full.error ? read(columns) : full
      })(),
      supabase.from('candidate_cvs').select('id,file_name,storage_path,uploaded_at').eq('candidate_id', candidateId).maybeSingle(),
      supabase.from('candidate_photos').select('id,storage_path').eq('candidate_id', candidateId).maybeSingle(),
    ])
    const failed = documents.error || cv.error || photo.error
    if (failed) setError(`Unable to load your files: ${failed.message}`)
    setFiles({ documents: documents.data || [], cv: cv.data || null, photo: photo.data || null })
    if (photo.data) {
      const { data } = await supabase.storage.from(BUCKET).createSignedUrl(photo.data.storage_path, 3600)
      setPhotoUrl(data?.signedUrl || '')
    }
  }, [])

  useEffect(() => {
    let active = true

    async function load() {
      const { data, error: candidateError } = await supabase.from('candidates').select(PROFILE_COLUMNS).eq('profile_id', user.id).maybeSingle()
      if (!active) return
      if (candidateError || !data) {
        setError(candidateError?.message || 'Your candidate profile could not be found. Contact RPSL support.')
        setLoading(false)
        return
      }
      // The stored session can be older than the account, so ask for the latest.
      const { data: account } = await supabase.auth.getUser()
      if (!active) return
      if (account?.user) setVerifiedPhone(verifiedPhoneOf(account.user))
      setCandidate(data)
      setForm(toForm(data))

      const [openVacancies] = await Promise.all([
        selectVacancies((columns) => supabase.from('vacancies').select(columns).eq('status', 'Open').order('created_at', { ascending: false }), 'id,job_title,department,location,openings'),
        loadApplications(),
        loadFiles(data.id),
        supabase.from('notifications').select('id,title,message,created_at').eq('profile_id', user.id).order('created_at', { ascending: false }).limit(5)
          .then(({ data: rows }) => { if (active) setAlerts(rows || []) }),
      ])
      const enabled = await seafarerEnabled()
      if (!active) return
      setSeafarer(enabled)
      if (openVacancies.error) setError(`Unable to load vacancies: ${openVacancies.error.message}`)
      else setVacancies(openVacancies.data || [])
      setLoading(false)
    }

    load().catch((loadError) => {
      if (!active) return
      setError(`Unable to load your candidate dashboard: ${loadError.message}`)
      setLoading(false)
    })
    return () => { active = false }
  }, [user.id, loadApplications, loadFiles])

  function open(next) {
    setSection(next)
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  // Shows errors from the network as a message instead of failing silently.
  async function run(key, task) {
    setError('')
    setNotice('')
    setBusy(key)
    try {
      await task()
    } catch (taskError) {
      setError(taskError.message || 'Something went wrong. Please try again.')
    } finally {
      setBusy('')
    }
  }

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function storeProfile(mobile) {
    const experienceMonths = form.experience_months === '' ? null : Number(form.experience_months)
    if (experienceMonths !== null && (!Number.isInteger(experienceMonths) || experienceMonths < 0)) {
      throw new Error('Enter experience as a non-negative whole number of months.')
    }
    const { error: saveError } = await supabase.rpc('update_my_candidate_profile', {
      p_full_name: form.full_name.trim(),
      p_father_name: form.father_name || null,
      p_mother_name: form.mother_name || null,
      p_date_of_birth: form.date_of_birth || null,
      p_gender: form.gender || null,
      p_mobile: mobile,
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
    if (saveError) throw new Error(`Could not save your profile: ${saveError.message}`)
    const { data, error: reloadError } = await supabase.from('candidates').select(PROFILE_COLUMNS).eq('profile_id', user.id).maybeSingle()
    if (reloadError || !data) throw new Error(reloadError?.message || 'Profile saved, but it could not be reloaded.')
    setCandidate(data)
    setForm(toForm(data))
  }

  // The number just verified becomes the one RPSL sees on the profile.
  async function phoneVerified(number) {
    setVerifiedPhone(number)
    setNewPhone('')
    await run('profile', async () => {
      await storeProfile(number)
      setNotice('Your mobile number is verified.')
    })
  }

  function saveProfile(event) {
    event.preventDefault()
    run('profile', async () => {
      if (!form.full_name.trim() || !(form.mobile || '').trim()) throw new Error('Full name and mobile number are required.')
      const number = toE164(form.mobile)
      if (!number) throw new Error('Enter a valid mobile number, with the country code if it is not Indian.')
      // A new number is kept aside until its SMS code is entered.
      const changed = number !== verifiedPhone
      await storeProfile(changed ? candidate.mobile : number)
      if (changed) setNewPhone(number)
      setNotice(changed ? 'Profile saved. Verify the new number below to update it.' : 'Your profile has been saved.')
    })
  }

  function apply(vacancy) {
    run(vacancy.id, async () => {
      const { error: applyError } = await supabase.from('applications').insert({ candidate_id: candidate.id, vacancy_id: vacancy.id })
      if (applyError) {
        throw new Error(applyError.code === '23505' ? 'You have already applied for this vacancy.' : `Could not apply: ${applyError.message}`)
      }
      await loadApplications()
      setNotice(`Application sent for ${vacancy.job_title}.`)
    })
  }

  function upload(kind, file, category, expiry) {
    const rule = UPLOADS[kind]
    return run(kind, async () => {
      if (!rule.types.includes(file.type) || file.size > rule.maxMb * 1024 * 1024) {
        throw new Error(`Unsupported file type or size. The maximum is ${rule.maxMb} MB.`)
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const storagePath = `${user.id}/${rule.folder}/${crypto.randomUUID()}-${safeName}`
      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, file, { contentType: file.type, upsert: false })
      if (uploadError) throw new Error(`Could not upload the file: ${uploadError.message}`)
      const record = { candidate_id: candidate.id, storage_path: storagePath, file_name: file.name, mime_type: file.type, file_size: file.size }
      if (category) record.category = category
      if (expiry) record.expiry_date = expiry
      const { error: recordError } = await supabase.from(rule.table).insert(record)
      if (recordError) throw new Error(`Could not save the file details: ${recordError.message}`)
      await loadFiles(candidate.id)
      setNotice('File uploaded.')
    })
  }

  function pickFile(kind) {
    return (event) => {
      const file = event.target.files[0]
      event.target.value = ''
      if (file) upload(kind, file)
    }
  }

  function addDocument(event) {
    event.preventDefault()
    const element = event.currentTarget
    const data = new FormData(element)
    const file = data.get('file')
    if (!file?.size) {
      setError('Choose a file to upload.')
      return
    }
    upload('document', file, data.get('category'), data.get('expiry_date')).then(() => element.reset())
  }

  function viewFile(record) {
    // Open the tab during the click so the browser does not block it.
    const tab = window.open('about:blank', '_blank')
    if (!tab) {
      setError('Allow pop-ups to open this file.')
      return
    }
    run('view', async () => {
      const { data, error: urlError } = await supabase.storage.from(BUCKET).createSignedUrl(record.storage_path, 60)
      if (urlError) {
        tab.close()
        throw new Error(`Could not open the file: ${urlError.message}`)
      }
      tab.location.replace(data.signedUrl)
    })
  }

  const name = candidate?.full_name || user.user_metadata?.full_name || user.email
  const keyFields = candidate ? [candidate.full_name, candidate.mobile, candidate.date_of_birth, candidate.address, candidate.qualification] : []
  const completion = keyFields.length ? Math.round((keyFields.filter(Boolean).length / keyFields.length) * 100) : 0
  const verified = files.documents.filter((document) => document.verification_status === 'Verified').length
  const pending = files.documents.filter((document) => document.verification_status === 'Pending').length
  const appliedRoles = new Set(applications.map(roleKey))
  const expiring = files.documents.map((document) => ({ ...document, expiry: expiryState(document.expiry_date) })).filter((document) => document.expiry?.label)
  const shownVacancies = filterVacancies(vacancies, filters)
  const categories = seafarer ? [DOCUMENT_CATEGORIES[0], ...SEAFARER_DOCUMENTS, ...DOCUMENT_CATEGORIES.slice(1)] : DOCUMENT_CATEGORIES
  const sectionLabel = SECTIONS.find(([key]) => key === section)[1]

  const cards = [
    ['applications', 'My applications', applications.length ? `Follow the progress of your ${applications.length} application(s).` : 'Your application status appears here after you apply.'],
    ['documents', 'My documents', `${files.documents.length} uploaded${files.cv ? ' · CV on file' : ' · CV not uploaded yet'}`],
    ['vacancies', 'Open vacancies', `${vacancies.length} open role(s) you can apply for.`],
    ['profile', 'My profile', `${completion}% complete. Keep your contact details and qualifications up to date.`],
  ]

  if (!loading && candidate && !verifiedPhone) {
    return (
      <div className="cd cd-gate">
        <p className="cd-gate__brand"><Logo className="cd-gate__logo" /><strong>RPSL</strong></p>
        <ol className="cd-gate__steps" aria-label="Account verification">
          <li className="is-done"><span aria-hidden="true">✓</span>Email verified</li>
          <li aria-current="step"><span aria-hidden="true">2</span>Mobile number</li>
        </ol>
        <PhoneVerify initialPhone={candidate.mobile} onVerified={phoneVerified} onCancel={onLogout} cancelLabel="Sign out" />
      </div>
    )
  }

  return (
    <div className="cd">
      <header className="cd-mobilebar">
        {section === 'home'
          ? <a href="#/home" aria-label="Back to website">←</a>
          : <button type="button" onClick={() => open('home')} aria-label="Back to dashboard">←</button>}
        <strong>{section === 'home' ? 'My dashboard' : sectionLabel}</strong>
        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}><Menu /></button>
      </header>

      {menuOpen && <button type="button" className="cd-backdrop" onClick={() => setMenuOpen(false)} aria-label="Close menu" />}
      <aside className={`cd-sidebar${menuOpen ? ' is-open' : ''}`}>
        <button type="button" className="cd-sidebar__close" onClick={() => setMenuOpen(false)} aria-label="Close menu"><Close /></button>
        <Avatar url={photoUrl} name={name} className="cd-sidebar__avatar" />
        <strong className="cd-sidebar__name">{name}</strong>
        <nav aria-label="Candidate sections">
          {SECTIONS.map(([key, label]) => (
            <button type="button" key={key} className={section === key ? 'is-active' : ''} aria-current={section === key ? 'page' : undefined} onClick={() => open(key)}><TabIcon name={key} />{label}</button>
          ))}
        </nav>
        <div className="cd-sidebar__footer">
          <a href="#/home">Visit website</a>
          <button type="button" onClick={onLogout}>Sign out</button>
          <small>© {new Date().getFullYear()} RPSL. All rights reserved.</small>
        </div>
      </aside>

      <div className="cd-main">
        <p className="cd-breadcrumbs">
          <button type="button" onClick={() => open('home')}>Home</button>
          <span aria-hidden="true">›</span>
          <span>{section === 'home' ? 'Candidate portal' : sectionLabel}</span>
        </p>

        {(authError || error) && <p className="cd-message is-error" role="alert">{authError || error}</p>}
        {notice && <p className="cd-message" role="status">{notice}</p>}

        {loading && <ShipLoader label="Loading your secure dashboard…" />}
        {!loading && !candidate && <button type="button" className="cd-button" onClick={onLogout}>Sign out</button>}

        {!loading && candidate && <>
          {section === 'home' && <>
            <h1 className="cd-title">Here is an <span className="accent">overview</span> of the info you share with RPSL</h1>
            <section className="cd-hero">
              <div className="cd-hero__photo">
                <Avatar url={photoUrl} name={name} className="cd-hero__avatar" />
                {!files.photo && (
                  <label className="cd-hero__add" title="Add your photo">
                    <span aria-hidden="true">{busy === 'photo' ? '…' : '+'}</span>
                    <input type="file" accept={IMAGE_TYPES.join(',')} onChange={pickFile('photo')} disabled={Boolean(busy)} aria-label="Add your photo" />
                  </label>
                )}
              </div>
              <div className="cd-hero__details">
                <h2>{name}</h2>
                <p>{candidate.category || 'Candidate'}{candidate.candidate_code ? ` · ${candidate.candidate_code}` : ''}</p>
                <p>Status <b className={`cd-status ${statusTone(applications[0]?.status)}`}>{applications[0]?.status || 'Profile registered'}</b></p>
              </div>
              <p className="cd-info">This is the information RPSL’s recruitment team reviews. Changes you make are visible to them straight away.</p>
            </section>

            <div className="cd-stats">
              <div><b className="is-green">{verified}</b><span>Verified documents</span></div>
              <div><b className="is-orange">{pending}</b><span>Awaiting verification</span></div>
              <div><b>{completion}%</b><span>Profile complete</span></div>
            </div>

            {expiring.length > 0 && <section className="cd-panel" aria-label="Documents to renew">
              <h2>Documents to renew</h2>
              {expiring.map((document) => (
                <article className="cd-row" key={document.id}>
                  <div><strong>{document.category}</strong><small>Expiry date {formatDate(document.expiry_date)}</small></div>
                  <b className={`cd-pill ${document.expiry.tone}`}>{document.expiry.label}</b>
                </article>
              ))}
            </section>}
            {alerts.length > 0 && <section className="cd-panel" aria-label="Notifications">
              <h2>Notifications</h2>
              {alerts.map((alert) => (
                <article className="cd-row" key={alert.id}>
                  <div><strong>{alert.title}</strong><small>{alert.message} · {formatDate(alert.created_at)}</small></div>
                </article>
              ))}
            </section>}
            <div className="cd-cards">
              {cards.map(([key, title, description]) => (
                <button type="button" className="cd-card" key={key} onClick={() => open(key)}>
                  <span><strong>{title}</strong><small>{description}</small></span>
                  <i aria-hidden="true"><ArrowRight /></i>
                </button>
              ))}
            </div>
          </>}

          {section === 'profile' && newPhone && <PhoneVerify key={newPhone} initialPhone={newPhone} onVerified={phoneVerified} onCancel={() => { setNewPhone(''); setForm((current) => ({ ...current, mobile: candidate.mobile })); setNotice('') }} cancelLabel="Keep my old number" />}

          {section === 'profile' && form && <section className="cd-panel">
            <h1><Accent>My profile</Accent></h1>
            <p className="cd-hint">Fields marked * are required.</p>
            <form onSubmit={saveProfile}>
              <div className="cd-grid">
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
                <label>Skills (separate with commas)<input name="skills" value={form.skills} onChange={updateField} placeholder="Navigation, safety, engine operations" /></label>
                <label className="cd-grid__wide">Address<input name="address" value={form.address || ''} onChange={updateField} autoComplete="street-address" /></label>
                <label>City<input name="city" value={form.city || ''} onChange={updateField} autoComplete="address-level2" /></label>
                <label>State<input name="state" value={form.state || ''} onChange={updateField} autoComplete="address-level1" /></label>
                <label>PIN code<input name="pin_code" value={form.pin_code || ''} onChange={updateField} autoComplete="postal-code" /></label>
              </div>
              <button type="submit" className="cd-button" disabled={busy === 'profile'}>{busy === 'profile' ? 'Saving…' : 'Save profile'}</button>
            </form>
          </section>}

          {section === 'profile' && <LiveSelfie userId={user.id} candidateId={candidate.id} onSaved={() => loadFiles(candidate.id)} />}

          {section === 'profile' && seafarer && <SeafarerForm candidateId={candidate.id} />}

          {section === 'vacancies' && <section className="cd-panel">
            <h1><Accent>Open vacancies</Accent></h1>
            {vacancies.length > 0 && <VacancyFilters vacancies={vacancies} value={filters} onChange={setFilters} />}
            {vacancies.length > 0 && !shownVacancies.length && <p className="cd-empty">No vacancies match your search.</p>}
            {vacancies.length ? shownVacancies.map((vacancy) => (
              <article className="cd-row" key={vacancy.id}>
                <div><strong>{vacancy.job_title}</strong><small>{vacancy.department} · {vacancy.location || 'Location to be confirmed'} · {vacancy.openings} opening(s)</small>
                  {audienceOf(vacancy) && <small>Who can apply: {audienceText(audienceOf(vacancy))}</small>}
                  {(vacancy.rank || vacancy.vessel_type || vacancy.joining_date) && <small>{[vacancy.rank, vacancy.vessel_type, vacancy.joining_date && `Joining ${formatDate(vacancy.joining_date)}`].filter(Boolean).join(' · ')}</small>}
                </div>
                {appliedRoles.has(roleKey(vacancy))
                  ? <b className="cd-pill is-verified">✓ Applied</b>
                  : <button type="button" className="cd-button" onClick={() => apply(vacancy)} disabled={Boolean(busy)}>{busy === vacancy.id ? 'Applying…' : 'Apply'}</button>}
              </article>
            )) : <p className="cd-empty">There are no open vacancies right now.</p>}
          </section>}

          {section === 'applications' && <section className="cd-panel">
            <h1><Accent>My applications</Accent></h1>
            <ApplicationList applications={applications} empty="You have no applications yet. Apply from the Vacancies section." />
          </section>}

          {section === 'documents' && <>
            <section className="cd-panel">
              <h1><Accent>My CV</Accent></h1>
              {files.cv ? (
                <article className="cd-row">
                  <div><strong>{files.cv.file_name}</strong><small>Uploaded {formatDate(files.cv.uploaded_at)} · Contact RPSL to replace it</small></div>
                  <button type="button" className="cd-button is-plain" onClick={() => viewFile(files.cv)}>View</button>
                </article>
              ) : (
                <label className="cd-upload">{busy === 'cv' ? 'Uploading…' : 'Upload your CV (PDF or Word, up to 20 MB)'}
                  <input type="file" accept=".pdf,.doc,.docx" onChange={pickFile('cv')} disabled={Boolean(busy)} />
                </label>
              )}
            </section>
            <section className="cd-panel">
              <h2>My documents</h2>
              <form className="cd-add" onSubmit={addDocument}>
                <label>Document type<select name="category">{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
                {seafarer && <label>Expiry date (if any)<input name="expiry_date" type="date" /></label>}
                <label>File (PDF or image, up to 20 MB)<input name="file" type="file" accept=".pdf,image/jpeg,image/png,image/webp" /></label>
                <button type="submit" className="cd-button" disabled={Boolean(busy)}>{busy === 'document' ? 'Uploading…' : 'Upload'}</button>
              </form>
              {files.documents.length ? files.documents.map((document) => (
                <article className="cd-row" key={document.id}>
                  <div>
                    <strong>{document.category}</strong>
                    <small>{document.file_name} · {formatDate(document.uploaded_at)}{document.expiry_date ? ` · Expires ${formatDate(document.expiry_date)}` : ''}{document.verification_remarks ? ` · ${document.verification_remarks}` : ''}</small>
                  </div>
                  <b className={`cd-pill is-${document.verification_status.toLowerCase()}`}>{document.verification_status}</b>
                  <button type="button" className="cd-button is-plain" onClick={() => viewFile(document)}>View</button>
                </article>
              )) : <p className="cd-empty">No documents uploaded yet.</p>}
            </section>
          </>}
        </>}
      </div>

      <BottomTabs
        label="Candidate tabs"
        tabs={[['home', 'Home'], ['vacancies', 'Vacancies'], ['applications', 'Applied'], ['documents', 'Documents'], ['profile', 'Profile']]
          .map(([key, label]) => ({ label, icon: key, active: section === key, onSelect: () => open(key) }))}
      />
    </div>
  )
}
