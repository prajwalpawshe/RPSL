import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { APPROVAL_LABELS, vacancyState } from '../../lib/vacancyApproval.js'
import './Recruitment.css'
import ShipLoader from '../loader/ShipLoader.jsx'
import { useBackClose, useHashSection } from '../../lib/history.js'
import SeafarerInfo from '../seafarer/SeafarerInfo.jsx'
import { AUDIENCES, RANKS, VESSEL_TYPES, audienceEnabled, audienceText, expiryState, seafarerEnabled } from '../../lib/seafarer.js'

// "Selected" is left out: only Main Admin can select a candidate.
const STAGES = ['New Application', 'Under Review', 'Documents Pending', 'Documents Verified', 'Shortlisted', 'Interview Scheduled', 'Rejected', 'On Hold']

const emptyVacancy = { job_title: '', department: 'Deck', location: '', openings: 1, qualification: '', salary_min: '', salary_max: '', application_deadline: '', required_documents: '', description: '', rank: '', vessel_type: '', joining_date: '', open_to: '' }

const toForm = (vacancy) => Object.fromEntries(Object.keys(emptyVacancy).map((key) => [key, key === 'required_documents' ? (vacancy[key] || []).join(', ') : vacancy[key] ?? '']))

async function openFile(path, report) {
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  const { data, error } = await supabase.storage.from('candidate-private').createSignedUrl(path, 60)
  if (error) {
    tab?.close()
    report(`Could not open the file: ${error.message}`)
  } else if (tab) tab.location.href = data.signedUrl
  else window.location.assign(data.signedUrl)
}

function Chip({ tone, children }) {
  return <span className={`rec-chip ${tone}`}>{children}</span>
}

function VacancyForm({ vacancy, seafarer, audience, busy, onSave, onCancel }) {
  const [form, setForm] = useState(vacancy.id ? toForm(vacancy) : emptyVacancy)
  const field = (name) => ({ name, value: form[name], onChange: (event) => setForm((current) => ({ ...current, [name]: event.target.value })) })

  function submit(event) {
    event.preventDefault()
    if (!form.job_title.trim()) return
    const approval = event.nativeEvent.submitter?.value || 'draft'
    onSave({
      job_title: form.job_title.trim(),
      department: form.department,
      location: form.location.trim() || null,
      openings: Number(form.openings) || 1,
      qualification: form.qualification.trim() || null,
      salary_min: form.salary_min === '' ? null : Number(form.salary_min),
      salary_max: form.salary_max === '' ? null : Number(form.salary_max),
      application_deadline: form.application_deadline || null,
      required_documents: form.required_documents.split(',').map((item) => item.trim()).filter(Boolean),
      description: form.description.trim() || null,
      ...(seafarer && { rank: form.rank || null, vessel_type: form.vessel_type || null, joining_date: form.joining_date || null }),
      ...(audience && { open_to: form.open_to || null }),
      status: 'Draft',
      approval_status: approval,
    })
  }

  return (
    <form className="att-card att-form rec-form" onSubmit={submit}>
      <h2>{vacancy.id ? 'Edit vacancy' : 'New vacancy'}</h2>
      {vacancy.status === 'Open' && <p className="rec-warning">This vacancy is live. Saving removes it from the website until Main Admin approves the change.</p>}
      <label>Job title<input className="att-input" required {...field('job_title')} /></label>
      <div className="rec-form__row">
        <label>Department<select className="att-input" {...field('department')}><option>Deck</option><option>Engine</option><option>Offshore</option><option>Support</option></select></label>
        <label>Openings<input className="att-input" type="number" min="1" required {...field('openings')} /></label>
        <label>Location<input className="att-input" {...field('location')} /></label>
        <label>Last date to apply<input className="att-input" type="date" {...field('application_deadline')} /></label>
        <label>Salary from<input className="att-input" type="number" min="0" {...field('salary_min')} /></label>
        <label>Salary to<input className="att-input" type="number" min="0" {...field('salary_max')} /></label>
      </div>
      {audience && <label>Who can apply<select className="att-input" required {...field('open_to')}><option value="">Select</option>{AUDIENCES.map((item) => <option key={item.value} value={item.value}>{audienceText(item.value)}</option>)}</select></label>}
      {seafarer && <div className="rec-form__row">
        <label>Rank<select className="att-input" {...field('rank')}><option value="">Select</option>{RANKS.map((rank) => <option key={rank}>{rank}</option>)}</select></label>
        <label>Vessel type<select className="att-input" {...field('vessel_type')}><option value="">Select</option>{VESSEL_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
        <label>Joining date<input className="att-input" type="date" {...field('joining_date')} /></label>
      </div>}
      <label>Eligibility<input className="att-input" {...field('qualification')} /></label>
      <label>Required documents <small>Separate with commas</small><input className="att-input" {...field('required_documents')} /></label>
      <label>Description<textarea className="att-input" {...field('description')} /></label>
      <div className="rec-actions">
        <button type="submit" className="att-btn att-btn--primary" value="pending_approval" disabled={busy}>Submit for approval</button>
        <button type="submit" className="att-btn att-btn--secondary" value="draft" disabled={busy}>Save draft</button>
        <button type="button" className="att-btn att-btn--secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function ApplicationCard({ candidate, application, cv, busy, onSave, report }) {
  const [status, setStatus] = useState(application.status)
  const [remarks, setRemarks] = useState(application.internal_remarks || '')
  const [message, setMessage] = useState('')
  const locked = application.status === 'Selected'

  return (
    <article className="att-card rec-card">
      <div className="rec-card__head">
        <div><strong>{candidate.full_name}</strong><small>{candidate.candidate_code} · {application.vacancy?.job_title || candidate.category}</small></div>
        <Chip tone={`status-${application.status.toLowerCase().replaceAll(' ', '-')}`}>{application.status}</Chip>
      </div>
      {cv && <button type="button" className="rec-link" onClick={() => openFile(cv.storage_path, report)}>Open CV: {cv.file_name}</button>}
      <SeafarerInfo candidateId={candidate.id} />
      <details>
        <summary>Update progress</summary>
        <div className="att-form">
          <label>Status<select className="att-input" value={status} disabled={locked} onChange={(event) => setStatus(event.target.value)}>{locked && <option>Selected</option>}{STAGES.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
          <label>Internal remarks<textarea className="att-input" value={remarks} onChange={(event) => setRemarks(event.target.value)} /></label>
          <label>Message to candidate <small>They will see this</small><input className="att-input" value={message} onChange={(event) => setMessage(event.target.value)} /></label>
          <div className="rec-actions">
            <button type="button" className="att-btn att-btn--primary" disabled={busy} onClick={() => { onSave(application.id, { status, internal_remarks: remarks || null, ...(message.trim() && { candidate_message: message.trim() }) }); setMessage('') }}>Save</button>
            {!locked && <button type="button" className="att-btn att-btn--secondary" disabled={busy} onClick={() => { setStatus('Documents Pending'); onSave(application.id, { status: 'Documents Pending', candidate_message: message.trim() || 'Please upload your documents.' }); setMessage('') }}>Request documents</button>}
          </div>
        </div>
      </details>
    </article>
  )
}

// The selfie is shown on the card, so it can be checked without opening it.
function SelfiePreview({ record }) {
  const [url, setUrl] = useState('')

  useEffect(() => {
    let active = true
    supabase.storage.from('candidate-private').createSignedUrl(record.storage_path, 3600)
      .then(({ data }) => { if (active) setUrl(data?.signedUrl || '') })
    return () => { active = false }
  }, [record.storage_path])

  return (
    <figure className="rec-selfie">
      {url && <img src={url} alt={`Live selfie of ${record.candidate?.full_name || 'the candidate'}`} />}
      <figcaption>Taken {new Date(record.uploaded_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</figcaption>
    </figure>
  )
}

function DocumentCard({ record, busy, onDecide, report }) {
  const [remarks, setRemarks] = useState(record.verification_remarks || '')

  function decide(verification_status) {
    if (verification_status === 'Rejected' && !remarks.trim()) {
      report('Write what the candidate needs to correct.')
      return
    }
    onDecide(record.id, { verification_status, verification_remarks: remarks.trim() || null })
  }

  return (
    <article className="att-card rec-card">
      <div className="rec-card__head">
        <div><strong>{record.category}</strong><small>{record.candidate?.full_name} · {record.candidate?.candidate_code}</small></div>
        <Chip tone={record.verification_status === 'Verified' ? 'status-selected' : record.verification_status === 'Rejected' ? 'status-rejected' : 'status-documents-pending'}>{record.verification_status === 'Rejected' ? 'Needs correction' : record.verification_status}</Chip>
      </div>
      {record.category === 'Live Selfie' && <SelfiePreview record={record} />}
      <button type="button" className="rec-link" onClick={() => openFile(record.storage_path, report)}>Open {record.file_name}</button>
      {record.expiry_date && <small>Expiry date {record.expiry_date.split('-').reverse().join('/')} {expiryState(record.expiry_date).label && <b>({expiryState(record.expiry_date).label})</b>}</small>}
      <div className="att-form">
        <label>Remark <small>The candidate sees this</small><input className="att-input" value={remarks} onChange={(event) => setRemarks(event.target.value)} /></label>
        <div className="rec-actions">
          <button type="button" className="att-btn att-btn--success" disabled={busy} onClick={() => decide('Verified')}>Verify</button>
          <button type="button" className="att-btn att-btn--secondary" disabled={busy} onClick={() => decide('Rejected')}>Needs correction</button>
        </div>
      </div>
    </article>
  )
}

export default function Recruitment({ profile, access }) {
  const tabs = [...(access.recruitment ? [['vacancies', 'Vacancies'], ['candidates', 'Candidates']] : []), ...(access.documents ? [['documents', 'Documents']] : [])]
  const [tab, setTab] = useHashSection(tabs.map(([key]) => key), 'employee/work')
  const [data, setData] = useState(null)
  const [editing, setEditing] = useState(null)
  useBackClose(Boolean(editing), () => setEditing(null))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [seafarer, setSeafarer] = useState(false)
  const [audience, setAudience] = useState(false)

  useEffect(() => {
    seafarerEnabled().then(setSeafarer)
    audienceEnabled().then(setAudience)
  }, [])

  const load = useCallback(async () => {
    const none = Promise.resolve({ data: [] })
    const results = await Promise.all([
      access.recruitment ? supabase.from('vacancies').select('*').order('created_at', { ascending: false }) : none,
      access.recruitment ? supabase.from('candidates').select('id,candidate_code,full_name,category,applications(*,vacancy:vacancies(job_title))').order('created_at', { ascending: false }) : none,
      access.recruitment ? supabase.from('candidate_cvs').select('id,candidate_id,file_name,storage_path') : none,
      access.documents ? supabase.from('candidate_documents').select('*,candidate:candidates(candidate_code,full_name)').order('uploaded_at', { ascending: false }).limit(100) : none,
    ])
    const failed = results.find((result) => result.error)
    if (failed) setError(`Unable to load: ${failed.error.message}`)
    const [vacancies, candidates, cvs, documents] = results.map((result) => result.data || [])
    setData({ vacancies, candidates, cvs, documents })
  }, [access.recruitment, access.documents])

  useEffect(() => {
    Promise.resolve().then(load)
  }, [load])

  async function save(request, done) {
    setBusy(true)
    setError('')
    setNotice('')
    const { error: saveError } = await request
    if (saveError) setError(`Could not save: ${saveError.message}`)
    else {
      await load()
      setNotice(done)
    }
    setBusy(false)
    return !saveError
  }

  async function saveVacancy(values) {
    const request = editing.id
      ? supabase.from('vacancies').update(values).eq('id', editing.id)
      : supabase.from('vacancies').insert({ ...values, created_by: profile.id })
    if (await save(request, values.approval_status === 'pending_approval' ? 'Sent to Main Admin for approval.' : 'Draft saved.')) setEditing(null)
  }

  if (!data) return <ShipLoader label="Loading recruitment work…" />

  const waiting = data.vacancies.filter((vacancy) => vacancy.approval_status === 'pending_approval').length
  const returned = data.vacancies.filter((vacancy) => ['changes_requested', 'rejected'].includes(vacancy.approval_status)).length
  const applications = data.candidates.flatMap((candidate) => (candidate.applications || []).map((application) => ({ candidate, application })))
  const documents = [...data.documents].sort((a, b) => Number(b.verification_status === 'Pending') - Number(a.verification_status === 'Pending'))

  return (
    <div className="rec">
      <div className="rec-tabs" role="tablist" aria-label="Recruitment work">
        {tabs.map(([key, label]) => <button type="button" role="tab" key={key} aria-selected={tab === key} className={tab === key ? 'is-active' : ''} onClick={() => { setTab(key); setEditing(null); setError(''); setNotice('') }}>{label}</button>)}
      </div>
      {error && <p className="rec-message is-error" role="alert">{error}</p>}
      {notice && <p className="rec-message" role="status">{notice}</p>}

      {tab === 'vacancies' && (editing
        ? <VacancyForm vacancy={editing} seafarer={seafarer} audience={audience} busy={busy} onSave={saveVacancy} onCancel={() => setEditing(null)} />
        : <>
          <div className="rec-toolbar">
            <span><strong>{waiting}</strong> awaiting approval · <strong>{returned}</strong> returned to you</span>
            <button type="button" className="att-btn att-btn--primary" onClick={() => setEditing({})}>＋ New vacancy</button>
          </div>
          <div className="rec-grid">
            {data.vacancies.map((vacancy) => {
              const state = vacancyState(vacancy)
              return (
                <article className="att-card rec-card" key={vacancy.id}>
                  <div className="rec-card__head">
                    <div><strong>{vacancy.job_title}</strong><small>{vacancy.department} · {vacancy.openings} openings{vacancy.location ? ` · ${vacancy.location}` : ''}{vacancy.rank ? ` · ${vacancy.rank}` : ''}{vacancy.vessel_type ? ` · ${vacancy.vessel_type}` : ''}</small></div>
                    <Chip tone={state.tone}>{state.label}</Chip>
                  </div>
                  {vacancy.admin_remarks && vacancy.approval_status !== 'approved' && <p className="rec-warning">Main Admin: {vacancy.admin_remarks}</p>}
                  {vacancy.approval_status === 'pending_approval'
                    ? <small>{APPROVAL_LABELS.pending_approval} by Main Admin</small>
                    : <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => setEditing(vacancy)}>Edit</button>}
                </article>
              )
            })}
            {!data.vacancies.length && <p className="att-card">No vacancies yet.</p>}
          </div>
        </>)}

      {tab === 'candidates' && (
        <div className="rec-grid">
          {applications.map(({ candidate, application }) => (
            <ApplicationCard key={application.id} candidate={candidate} application={application} cv={data.cvs.find((item) => item.candidate_id === candidate.id)} busy={busy} report={setError}
              onSave={(id, values) => save(supabase.from('applications').update(values).eq('id', id), 'Application updated.')} />
          ))}
          {!applications.length && <p className="att-card">No applications yet.</p>}
        </div>
      )}

      {tab === 'documents' && (
        <div className="rec-grid">
          {documents.map((record) => (
            <DocumentCard key={record.id} record={record} busy={busy} report={setError}
              onDecide={(id, values) => save(supabase.from('candidate_documents').update({ ...values, verified_by: profile.id, verified_at: new Date().toISOString() }).eq('id', id), 'Document decision saved.')} />
          ))}
          {!documents.length && <p className="att-card">No documents to check.</p>}
        </div>
      )}
    </div>
  )
}
