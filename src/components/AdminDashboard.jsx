import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { HR_ROLES } from '../lib/employeeAccess.js'
import HRWorkspace, { HR_SECTIONS } from './hr/HRWorkspace.jsx'
import { APPROVER_ROLES, approvalEnabled, vacancyState } from '../lib/vacancyApproval.js'
import SeafarerInfo from './seafarer/SeafarerInfo.jsx'
import { AUDIENCES, RANKS, SEAFARER_DOCUMENTS, VESSEL_TYPES, audienceEnabled, audienceText, seafarerEnabled } from '../lib/seafarer.js'
import './AdminDashboard.css'
import Accent from './Accent.jsx'
import ShipLoader from './loader/ShipLoader.jsx'
import { useBackClose, useHashSection } from '../lib/history.js'
import { Logo } from './icons.jsx'

const stages = ['New Application', 'Under Review', 'Documents Pending', 'Documents Verified', 'Shortlisted', 'Interview Scheduled', 'Selected', 'Rejected', 'On Hold']

const demoCandidates = [
  { id: 'demo-1', candidate_code: 'RPSL-2026-1048', full_name: 'Arjun Patel', email: 'arjun.patel@example.com', mobile: '+91 98765 41028', category: 'GP Rating', city: 'Mumbai', created_at: '2026-12-11T09:30:00Z', applications: [{ id: 'app-1', status: 'New Application', applied_at: '2026-12-11T09:30:00Z', vacancy: { job_title: 'GP Rating Trainee' } }] },
  { id: 'demo-2', candidate_code: 'RPSL-2026-1047', full_name: 'Rohan Deshmukh', email: 'rohan.d@example.com', mobile: '+91 98220 78134', category: 'Open CDC', city: 'Goa', created_at: '2026-12-10T09:30:00Z', applications: [{ id: 'app-2', status: 'Under Review', applied_at: '2026-12-10T09:30:00Z', vacancy: { job_title: 'Deck Rating' } }] },
  { id: 'demo-3', candidate_code: 'RPSL-2026-1046', full_name: 'Karthik Nair', email: 'karthik.nair@example.com', mobile: '+91 97444 22910', category: 'Engine', city: 'Kochi', created_at: '2026-12-10T08:30:00Z', applications: [{ id: 'app-3', status: 'Shortlisted', applied_at: '2026-12-10T08:30:00Z', vacancy: { job_title: 'Engine Rating' } }] },
  { id: 'demo-4', candidate_code: 'RPSL-2026-1045', full_name: 'Sahil Khan', email: 'sahil.khan@example.com', mobile: '+91 97691 60382', category: 'Deck', city: 'Pune', created_at: '2026-12-09T08:30:00Z', applications: [{ id: 'app-4', status: 'Interview Scheduled', applied_at: '2026-12-09T08:30:00Z', vacancy: { job_title: 'Able Seaman' } }] },
  { id: 'demo-5', candidate_code: 'RPSL-2026-1044', full_name: 'Vikas Sharma', email: 'vikas.sharma@example.com', mobile: '+91 99304 11872', category: 'Open CDC', city: 'Surat', created_at: '2026-12-08T08:30:00Z', applications: [{ id: 'app-5', status: 'Documents Pending', applied_at: '2026-12-08T08:30:00Z', vacancy: { job_title: 'Engine Cadet' } }] },
  { id: 'demo-6', candidate_code: 'RPSL-2026-1043', full_name: 'Mohammed Imran', email: 'm.imran@example.com', mobile: '+91 99876 34521', category: 'GP Rating', city: 'Chennai', created_at: '2026-12-07T08:30:00Z', applications: [{ id: 'app-6', status: 'Selected', applied_at: '2026-12-07T08:30:00Z', vacancy: { job_title: 'GP Rating Trainee' } }] },
]

const demoVacancies = [
  { id: 'vac-1', vacancy_code: 'VAC-026', job_title: 'GP Rating Trainee', department: 'Deck', location: 'India', openings: 12, status: 'Open', applications: [{ count: 28 }] },
  { id: 'vac-2', vacancy_code: 'VAC-025', job_title: 'Engine Rating', department: 'Engine', location: 'Mumbai', openings: 6, status: 'Open', applications: [{ count: 14 }] },
  { id: 'vac-3', vacancy_code: 'VAC-024', job_title: 'Able Seaman', department: 'Deck', location: 'Goa', openings: 4, status: 'Closed', applications: [{ count: 17 }] },
]

const sidebarItems = [
  { label: 'Dashboard', icon: 'grid', group: 'Workspace' },
  { label: 'Candidate Management', icon: 'users', group: 'Workspace' },
  { label: 'Vacancy Management', icon: 'briefcase', group: 'Workspace' },
  { label: 'Applications', icon: 'clipboard', group: 'Workspace' },
  { label: 'CV Management', icon: 'file', group: 'Documents' },
  { label: 'Document Management', icon: 'folder', group: 'Documents' },
  { label: 'Selfie / Photo Gallery', icon: 'image', group: 'Documents' },
  { label: 'Document Verification', icon: 'check', group: 'Documents' },
  { label: 'Reports & Analytics', icon: 'chart', group: 'Administration' },
  { label: 'Admin & Employee Management', icon: 'shield', group: 'Administration' },
  { label: 'Notifications', icon: 'bell', group: 'Administration' },
  { label: 'Activity Logs', icon: 'clock', group: 'Administration' },
  { label: 'Settings', icon: 'settings', group: 'Account' },
  { label: 'My Profile', icon: 'users', group: 'Account' },
]

// HR group: employees, attendance and payroll. Shown to HR/admin roles only;
// the database enforces the same rule. Also available standalone at #/admin/hr.
const hrIcons = { overview: 'grid', employees: 'users', attendance: 'clock', leaves: 'clipboard', corrections: 'file', announcements: 'bell', payroll: 'chart', holidays: 'check', settings: 'settings' }
const hrItems = HR_SECTIONS.map(([key, label]) => ({ label: key === 'overview' ? 'HR Overview' : label, icon: hrIcons[key], group: 'HR', hrKey: key }))

const iconPaths = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18" /></>,
  clipboard: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1ZM9 11h6M9 15h6" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
  folder: <><path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M3 9h18" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
  chart: <><path d="M3 3v18h18M8 15l4-4 3 3 6-7" /></>,
  shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z" /><path d="m9 12 2 2 4-4" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></>,
}

function Icon({ name }) {
  return <svg className="rms-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name] || iconPaths.grid}</svg>
}

function formatDate(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value))
}

function normalizeCandidate(candidate) {
  const application = [...(candidate.applications || [])].sort((a, b) => new Date(b.applied_at) - new Date(a.applied_at))[0]
  return {
    ...candidate,
    applicationId: application?.id,
    stage: application?.status || 'Registered',
    role: application?.vacancy?.job_title || candidate.category || 'Candidate',
    appliedAt: application?.applied_at || candidate.created_at,
    remarks: application?.internal_remarks || '',
  }
}

function downloadCsv(rows, filename) {
  const columns = ['Candidate ID', 'Candidate Name', 'Email', 'Phone', 'Role', 'Stage', 'Location', 'Applied On']
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = [columns, ...rows.map((row) => [row.candidate_code, row.full_name, row.email, row.mobile, row.role, row.stage, row.city, formatDate(row.appliedAt)])]
    .map((row) => row.map(escape).join(','))
    .join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}

function greeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

const SECTION_NAMES = [...sidebarItems, ...hrItems].map((item) => item.label)

export default function AdminDashboard({ user, role = null, previewMode = false, onLogout, authError = '' }) {
  const [section, setSection] = useHashSection(SECTION_NAMES, 'login')
  const [candidates, setCandidates] = useState(previewMode ? demoCandidates.map(normalizeCandidate) : [])
  const [vacancies, setVacancies] = useState(previewMode ? demoVacancies : [])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All stages')
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(!previewMode)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [showVacancyForm, setShowVacancyForm] = useState(false)
  const [seafarerOn, setSeafarerOn] = useState(false)
  const [audienceOn, setAudienceOn] = useState(false)
  const [showUploadForm, setShowUploadForm] = useState(false)
  const [moduleRecords, setModuleRecords] = useState({})
  const [moduleErrors, setModuleErrors] = useState({})
  const [approvalOn, setApprovalOn] = useState(previewMode)
  const [permissions, setPermissions] = useState([])
  const approver = previewMode || APPROVER_ROLES.includes(role)

  useBackClose(Boolean(selected), () => setSelected(null))
  useBackClose(showVacancyForm, () => setShowVacancyForm(false))
  useBackClose(showUploadForm, () => setShowUploadForm(false))

  const loadData = useCallback(async () => {
    if (previewMode || !supabase) {
      return
    }

    try {
      const [candidateResult, vacancyResult] = await Promise.all([
        supabase
          .from('candidates')
          .select('id,profile_id,candidate_code,full_name,email,mobile,category,city,state,qualification,experience_months,created_at,applications(id,status,applied_at,internal_remarks,vacancy:vacancies(job_title))')
          .order('created_at', { ascending: false }),
        supabase
          .from('vacancies')
          .select('*,applications(count)')
          .order('created_at', { ascending: false }),
      ])

      if (candidateResult.error || vacancyResult.error) {
        setError(candidateResult.error?.message || vacancyResult.error?.message || 'Unable to load recruitment data.')
        return
      }

      setCandidates(candidateResult.data.map(normalizeCandidate))
      setVacancies(vacancyResult.data)
      setApprovalOn(await approvalEnabled())
      setSeafarerOn(await seafarerEnabled())
      setAudienceOn(await audienceEnabled())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load recruitment data.')
    } finally {
      setLoading(false)
    }
  }, [previewMode])

  useEffect(() => {
    Promise.resolve().then(loadData)
  }, [loadData])

  useEffect(() => {
    const tableBySection = {
      'CV Management': ['candidate_cvs', 'id,candidate_id,storage_path,file_name,mime_type,file_size,uploaded_at,candidate:candidates(candidate_code,full_name,mobile,category)'],
      'Document Management': ['candidate_documents', 'id,candidate_id,storage_path,file_name,category,mime_type,file_size,verification_status,verification_remarks,uploaded_at,candidate:candidates(candidate_code,full_name,mobile,category)'],
      'Selfie / Photo Gallery': ['candidate_photos', 'id,candidate_id,storage_path,file_name,mime_type,file_size,uploaded_at,candidate:candidates(candidate_code,full_name,mobile,category)'],
      'Document Verification': ['candidate_documents', 'id,candidate_id,storage_path,file_name,category,mime_type,file_size,verification_status,verification_remarks,uploaded_at,candidate:candidates(candidate_code,full_name,mobile,category)'],
      'Admin & Employee Management': ['profiles', 'id,full_name,email,role,is_active,created_at'],
      Notifications: ['notifications', 'id,title,message,record_type,record_id,read_at,created_at'],
      'Activity Logs': ['activity_logs', 'id,actor_id,action,record_type,record_id,details,created_at'],
    }
    const config = tableBySection[section]
    if (!config || previewMode || !supabase) return undefined

    let active = true
    let query = supabase.from(config[0]).select(config[1])
    if (config[0] === 'profiles') query = query.neq('role', 'candidate')
    query.order('created_at', { ascending: false }).limit(100)
      .then(({ data, error: queryError }) => {
        if (!active) return
        if (queryError) {
          setModuleErrors((current) => ({ ...current, [section]: queryError.message }))
          return
        }
        setModuleRecords((current) => ({ ...current, [section]: data || [] }))
        setModuleErrors((current) => ({ ...current, [section]: '' }))
      })
      .catch((queryError) => {
        if (active) setModuleErrors((current) => ({ ...current, [section]: queryError instanceof Error ? queryError.message : 'Unable to load records.' }))
      })
    return () => { active = false }
  }, [section, previewMode])

  useEffect(() => {
    if (section !== 'Admin & Employee Management' || !approver || !approvalOn || !supabase) return
    supabase.from('staff_permissions').select('profile_id,recruitment,documents')
      .then(({ data }) => setPermissions(data || []))
  }, [section, approver, approvalOn])

  async function togglePermission(profileId, key) {
    const current = permissions.find((item) => item.profile_id === profileId)
    const next = { profile_id: profileId, recruitment: false, documents: false, ...current, [key]: !current?.[key] }
    const values = { recruitment: next.recruitment, documents: next.documents, updated_by: user?.id }
    const { error: saveError } = current
      ? await supabase.from('staff_permissions').update(values).eq('profile_id', profileId)
      : await supabase.from('staff_permissions').insert({ profile_id: profileId, ...values })
    if (saveError) {
      setToast(`Could not change access: ${saveError.message}`)
      return
    }
    setPermissions((list) => [...list.filter((item) => item.profile_id !== profileId), next])
    setToast('Access updated.')
  }

  async function reviewVacancy(vacancy, decision, remarks) {
    if (decision !== 'approved' && !remarks.trim()) {
      setToast('Write a remark so the employee knows what to change.')
      return
    }
    const values = { approval_status: decision, admin_remarks: remarks.trim() || null, status: decision === 'approved' ? 'Open' : 'Draft' }
    if (previewMode || !supabase) {
      setVacancies((current) => current.map((item) => item.id === vacancy.id ? { ...item, ...values } : item))
      setToast('Preview only — changes are not saved.')
      return
    }
    const { error: updateError } = await supabase.from('vacancies').update(values).eq('id', vacancy.id)
    if (updateError) {
      setToast(`Could not save the decision: ${updateError.message}`)
      return
    }
    await loadData()
    setToast(decision === 'approved' ? 'Approved and published.' : 'Sent back to the employee.')
  }

  async function submitVacancy(vacancy) {
    const { error: updateError } = await supabase.from('vacancies').update({ approval_status: 'pending_approval' }).eq('id', vacancy.id)
    if (updateError) {
      setToast(`Could not submit: ${updateError.message}`)
      return
    }
    await loadData()
    setToast('Sent to Main Admin for approval.')
  }

  async function refreshData() {
    setError('')
    setLoading(true)
    await loadData()
  }

  useEffect(() => {
    if (!toast) return undefined
    const timeout = window.setTimeout(() => setToast(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const filteredCandidates = useMemo(() => candidates.filter((candidate) => {
    const searchable = `${candidate.full_name} ${candidate.candidate_code} ${candidate.email} ${candidate.mobile} ${candidate.role} ${candidate.city}`
      .toLowerCase()
    return searchable.includes(search.toLowerCase())
      && (statusFilter === 'All stages' || candidate.stage === statusFilter)
  }), [candidates, search, statusFilter])

  const applications = candidates.flatMap((candidate) => (candidate.applications || []).map((application) => ({
    ...candidate,
    applicationId: application.id,
    stage: application.status,
    role: application.vacancy?.job_title || candidate.category || 'Candidate',
    appliedAt: application.applied_at,
    remarks: application.internal_remarks || '',
  })))
  const filteredApplications = applications.filter((application) => {
    const searchable = `${application.full_name} ${application.candidate_code} ${application.email} ${application.mobile} ${application.role} ${application.city}`
      .toLowerCase()
    return searchable.includes(search.toLowerCase())
      && (statusFilter === 'All stages' || application.stage === statusFilter)
  })
  const countStage = (stage) => applications.filter((candidate) => candidate.stage === stage).length
  const totalCandidates = candidates.length
  const activeVacancies = vacancies.filter((vacancy) => vacancy.status === 'Open').length
  const showHr = previewMode || HR_ROLES.includes(role)
  let navItems = showHr
    ? [...sidebarItems.filter((item) => item.group !== 'Account'), ...hrItems, ...sidebarItems.filter((item) => item.group === 'Account')]
    : sidebarItems
  if (!previewMode) navItems = [...navItems, { label: 'My attendance', icon: 'clock', group: 'Account', href: '#/employee/dashboard' }]
  const pendingVacancies = vacancies.filter((vacancy) => vacancy.approval_status === 'pending_approval').length
  const hrSection = showHr ? hrItems.find((item) => item.label === section)?.hrKey : undefined
  const navGroups = [...new Set(navItems.map((item) => item.group))]
  const moduleLoading = !previewMode
    && !moduleErrors[section]
    && !Object.prototype.hasOwnProperty.call(moduleRecords, section)

  function openCandidate(candidate) {
    setSelected(candidate)
  }

  async function changeStage(candidate, stage) {
    if (previewMode || !supabase || !candidate.applicationId) {
      setCandidates((current) => current.map((item) => item.id === candidate.id ? {
        ...item,
        stage,
        applications: (item.applications || []).map((application) => application.id === candidate.applicationId ? { ...application, status: stage } : application),
      } : item))
      setSelected((current) => current ? { ...current, stage } : null)
      setToast(previewMode ? 'Preview only — changes are not saved.' : 'Candidate has no linked application yet.')
      return
    }
    const { error: updateError } = await supabase.from('applications').update({ status: stage }).eq('id', candidate.applicationId)
    if (updateError) {
      setToast(`Could not update application: ${updateError.message}`)
      return
    }
    setCandidates((current) => current.map((item) => item.id === candidate.id ? {
      ...item,
      stage,
      applications: (item.applications || []).map((application) => application.id === candidate.applicationId ? { ...application, status: stage } : application),
    } : item))
    setSelected((current) => current ? { ...current, stage } : null)
    setToast('Application stage updated.')
  }

  async function addVacancy(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const vacancy = {
      job_title: String(form.get('job_title') || '').trim(),
      department: String(form.get('department') || 'Deck'),
      location: String(form.get('location') || '').trim(),
      openings: Number(form.get('openings') || 1),
      status: 'Open',
      created_by: user?.id,
    }
    if (approvalOn && !approver) Object.assign(vacancy, { status: 'Draft', approval_status: 'pending_approval' })
    if (seafarerOn) Object.assign(vacancy, { rank: form.get('rank') || null, vessel_type: form.get('vessel_type') || null, joining_date: form.get('joining_date') || null })
    if (audienceOn) vacancy.open_to = form.get('open_to') || null
    if (previewMode || !supabase) {
      setVacancies((current) => [{ ...vacancy, id: `preview-${Date.now()}`, vacancy_code: 'PREVIEW', applications: [{ count: 0 }] }, ...current])
      setToast('Preview only — vacancy was not saved.')
      setShowVacancyForm(false)
      return
    }
    const { error: insertError } = await supabase.from('vacancies').insert(vacancy)
    if (insertError) {
      setToast(`Could not create vacancy: ${insertError.message}`)
      return
    }
    await loadData()
    setShowVacancyForm(false)
    setToast(vacancy.status === 'Draft' ? 'Sent to Main Admin for approval.' : 'Vacancy published.')
  }

  async function toggleVacancy(vacancy) {
    const status = vacancy.status === 'Open' ? 'Closed' : 'Open'
    if (previewMode || !supabase) {
      setVacancies((current) => current.map((item) => item.id === vacancy.id ? { ...item, status } : item))
      setToast('Preview only — changes are not saved.')
      return
    }
    const { error: updateError } = await supabase.from('vacancies').update({ status }).eq('id', vacancy.id)
    if (updateError) {
      setToast(`Could not update vacancy: ${updateError.message}`)
      return
    }
    await loadData()
    setToast(`Vacancy ${status.toLowerCase()}.`)
  }

  async function saveRemarks(candidate, remarks) {
    if (previewMode || !supabase || !candidate.applicationId) {
      setToast(previewMode ? 'Preview only — remarks are not saved.' : 'This candidate has no application to attach remarks to.')
      return
    }
    const { error: updateError } = await supabase
      .from('applications')
      .update({ internal_remarks: remarks })
      .eq('id', candidate.applicationId)
    if (updateError) {
      setToast(`Could not save remarks: ${updateError.message}`)
      return
    }
    setCandidates((current) => current.map((item) => item.id === candidate.id ? {
      ...item,
      remarks,
      applications: (item.applications || []).map((application) => application.id === candidate.applicationId ? { ...application, internal_remarks: remarks } : application),
    } : item))
    setSelected((current) => current ? { ...current, remarks } : null)
    setToast('Internal remarks saved.')
  }

  async function openPrivateFile(record) {
    if (previewMode || !supabase) {
      setToast('Sample preview files are not stored.')
      return
    }
    const fileTab = window.open('about:blank', '_blank')
    if (!fileTab) {
      setToast('Allow pop-ups to open this private file.')
      return
    }
    const { data, error: fileError } = await supabase.storage
      .from('candidate-private')
      .createSignedUrl(record.storage_path, 60)
    if (fileError) {
      fileTab.close()
      setToast(`Could not open private file: ${fileError.message}`)
      return
    }
    fileTab.location.replace(data.signedUrl)
  }

  async function updateDocumentVerification(record, verification_status) {
    let remarks = null
    if (verification_status === 'Rejected') {
      remarks = window.prompt('What should the candidate correct? They will see this.', record.verification_remarks || '')
      if (remarks === null) return
    }
    if (previewMode || !supabase) {
      setToast('Preview only — verification changes are not saved.')
      return
    }
    const { error: updateError } = await supabase
      .from('candidate_documents')
      .update({
        verification_status,
        verification_remarks: remarks,
        verified_by: user?.id || null,
        verified_at: verification_status === 'Pending' ? null : new Date().toISOString(),
      })
      .eq('id', record.id)
    if (updateError) {
      setToast(`Could not update verification: ${updateError.message}`)
      return
    }
    setModuleRecords((current) => Object.fromEntries(
      Object.entries(current).map(([key, records]) => [key, records.map((item) => item.id === record.id ? { ...item, verification_status } : item)]),
    ))
    setToast('Document verification updated.')
  }

  async function uploadCandidateFile(event) {
    event.preventDefault()
    if (!supabase || previewMode) {
      setToast('Connect Supabase to upload private files.')
      return
    }
    const form = new FormData(event.currentTarget)
    const candidate = candidates.find((item) => item.id === form.get('candidate_id'))
    const file = form.get('file')
    if (!candidate || !(file instanceof File) || !file.size) {
      setToast('Choose a candidate and a file to upload.')
      return
    }

    const kind = form.get('kind')
    const maximumSize = kind === 'photo' ? 10 * 1024 * 1024 : 20 * 1024 * 1024
    const allowedTypes = kind === 'cv'
      ? ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
      : kind === 'photo'
        ? ['image/jpeg', 'image/png', 'image/webp']
        : ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
    if (!allowedTypes.includes(file.type) || file.size > maximumSize) {
      setToast(`Unsupported file type or size. Maximum size is ${kind === 'photo' ? '10' : '20'} MB.`)
      return
    }

    const folder = kind === 'cv' ? 'cv' : kind === 'photo' ? 'photos' : 'documents'
    const ownerFolder = candidate.profile_id || candidate.id
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const storagePath = `${ownerFolder}/${folder}/${crypto.randomUUID()}-${safeName}`
    const { error: uploadError } = await supabase.storage.from('candidate-private').upload(storagePath, file, { contentType: file.type, upsert: false })
    if (uploadError) {
      setToast(`Could not upload file: ${uploadError.message}`)
      return
    }

    const table = kind === 'cv' ? 'candidate_cvs' : kind === 'photo' ? 'candidate_photos' : 'candidate_documents'
    const metadata = {
      candidate_id: candidate.id,
      storage_path: storagePath,
      file_name: file.name,
      mime_type: file.type,
      file_size: file.size,
    }
    if (kind === 'document') metadata.category = form.get('category')
    const records = moduleRecords[section] || []
    const previous = ['cv', 'photo'].includes(kind) ? records.find((item) => item.candidate_id === candidate.id) : null
    const metadataResult = previous
      ? await supabase.from(table).update(metadata).eq('id', previous.id)
      : await supabase.from(table).insert(metadata)
    const metadataError = metadataResult.error
    if (metadataError) {
      const { error: cleanupError } = await supabase.storage.from('candidate-private').remove([storagePath])
      setToast(cleanupError
        ? `Could not save file details: ${metadataError.message}. Uploaded file cleanup also failed: ${cleanupError.message}`
        : `Could not save file details: ${metadataError.message}`)
      return
    }
    if (previous?.storage_path) {
      const { error: removeError } = await supabase.storage.from('candidate-private').remove([previous.storage_path])
      if (removeError) setToast(`New file saved, but old file cleanup failed: ${removeError.message}`)
    }
    setShowUploadForm(false)
    setToast('Private candidate file uploaded.')
    setSection(kind === 'cv' ? 'CV Management' : kind === 'photo' ? 'Selfie / Photo Gallery' : 'Document Management')
  }

  const isPipeline = section === 'Candidate Management' || section === 'Applications'
  const pageTitle = section === 'Dashboard' ? 'Recruitment overview' : section

  return (
    <section className="auth auth--dashboard rms-shell">
      <aside className="rms-sidebar">
        <a className="rms-brand" href="#/home">
          <span className="rms-brand__mark"><Logo /></span>
          <span><strong>RPSL COMPANY</strong><small>Recruitment Management</small></span>
        </a>
        <div className="rms-sidebar__search"><Icon name="grid" /><input value={search} onChange={(event) => { setSearch(event.target.value); setSection('Candidate Management') }} placeholder="Search candidates" aria-label="Search candidates" /></div>
        <nav className="rms-navigation" aria-label="Admin navigation">
          {navGroups.map((group) => (
            <div className="rms-navigation__group" key={group}>
              <p>{group}</p>
              {navItems.filter((item) => item.group === group).map((item) => (
                <button key={item.label} className={section === item.label ? 'is-active' : ''} type="button" title={item.label} aria-label={item.label} onClick={() => item.href ? window.location.assign(item.href) : setSection(item.label)}>
                  <Icon name={item.icon} /><span>{item.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="rms-sidebar__account">
          <div className="rms-sidebar__avatar">{(user?.email || 'AD').slice(0, 2).toUpperCase()}</div>
          <div><strong>{user?.user_metadata?.full_name || 'RPSL Admin'}</strong><small>Administrator</small></div>
          <button type="button" onClick={onLogout} aria-label="Sign out">↗</button>
        </div>
      </aside>

      <div className="rms-main">
        <header className="rms-topbar">
          <div className="rms-breadcrumb"><span>Workspace</span><b>/</b><strong>{section}</strong></div>
          <div className="rms-topbar__actions">
            <label className="rms-global-search"><Icon name="grid" /><input value={search} onChange={(event) => { setSearch(event.target.value); setSection('Candidate Management') }} placeholder="Search candidates, applications..." /></label>
            <button type="button" className="rms-topbar__notification" aria-label="Notifications" onClick={() => setSection('Notifications')}><Icon name="bell" /><i /></button>
            <button type="button" className="rms-user-menu" onClick={onLogout} aria-label={`Sign out ${user?.email || 'admin'}`}><span>{(user?.email || 'AD').slice(0, 2).toUpperCase()}</span><strong>{user?.user_metadata?.full_name || 'Admin'}</strong><small>Sign out</small></button>
          </div>
        </header>

        <main className="rms-content">
          {authError && <div className="rms-alert" role="alert">{authError}<button type="button" onClick={onLogout}>Retry sign out</button></div>}
          <div className="rms-page-heading">
            <div>{section === 'Dashboard' && <p>{greeting()}, {user?.user_metadata?.full_name?.split(' ')[0] || 'Admin'}</p>}<h1><Accent>{pageTitle}</Accent></h1>{(hrSection || section === 'Dashboard') && <span>{hrSection ? HR_SECTIONS.find(([key]) => key === hrSection)[2] : 'Here’s what’s happening with your recruitment today.'}</span>}</div>
            <div className="rms-page-heading__actions">
              {previewMode && <span className="rms-preview-badge">Sample preview</span>}
              {hrSection && <a className="rms-button rms-button--secondary" href={hrSection === 'overview' ? '#/admin/hr' : `#/admin/${hrSection}`}>Open HR workspace ↗</a>}
              {!hrSection && <button className="rms-button rms-button--primary" type="button" onClick={() => section === 'Vacancy Management' ? setShowVacancyForm(true) : ['CV Management', 'Document Management', 'Selfie / Photo Gallery'].includes(section) ? setShowUploadForm(true) : setSection('Candidate Management')}>＋ {section === 'Vacancy Management' ? 'Create vacancy' : ['CV Management', 'Document Management', 'Selfie / Photo Gallery'].includes(section) ? 'Upload file' : 'View candidates'}</button>}
            </div>
          </div>

          {error && <div className="rms-alert" role="alert">{error}<button type="button" onClick={refreshData}>Retry</button></div>}
          {loading && <ShipLoader label="Loading recruitment data…" />}

          {section === 'Dashboard' && !loading && (
            <>
              {approver && pendingVacancies > 0 && <button type="button" className="rms-approval-banner" onClick={() => setSection('Vacancy Management')}><strong>{pendingVacancies} {pendingVacancies === 1 ? 'vacancy needs' : 'vacancies need'} your approval</strong><span>Review →</span></button>}
              <div className="rms-stat-grid">
                <StatCard label="Registered candidates" value={totalCandidates} change="Candidate profiles" icon="users" tone="blue" />
                <StatCard label="Open vacancies" value={activeVacancies} change={`${vacancies.length} total roles`} icon="briefcase" tone="teal" />
                <StatCard label="Applications" value={applications.length} change="Across all vacancies" icon="clipboard" tone="purple" />
                <StatCard label="Awaiting review" value={countStage('New Application') + countStage('Under Review') + countStage('Documents Pending')} change="Needs your attention" icon="clock" tone="orange" />
              </div>
              <div className="rms-overview-grid">
                <section className="rms-card rms-chart-card">
                  <div className="rms-card__heading"><div><h2>Application pipeline</h2><p>Candidate progress by recruitment stage</p></div><span className="rms-period">All time⌄</span></div>
                  <PipelineChart applications={applications} />
                  <div className="rms-chart-legend"><span><i className="legend-blue" />Applications</span><span><i className="legend-teal" />Shortlisted</span><span><i className="legend-orange" />Selected</span></div>
                </section>
                <section className="rms-card rms-schedule-card">
                  <div className="rms-card__heading"><div><h2>Recruitment snapshot</h2><p>Current candidate pipeline</p></div><Icon name="chart" /></div>
                  <div className="rms-pipeline-list">
                    {[['New applications', countStage('New Application'), 'blue'], ['In review', countStage('Under Review'), 'orange'], ['Interview scheduled', countStage('Interview Scheduled'), 'purple'], ['Selected', countStage('Selected'), 'teal']].map(([label, count, color]) => (
                      <div key={label} className="rms-pipeline-row"><span><i className={`dot-${color}`} />{label}</span><strong>{count}</strong></div>
                    ))}
                  </div>
                  <button className="rms-link-button" type="button" onClick={() => setSection('Applications')}>Manage applications <span>→</span></button>
                </section>
              </div>
              <section className="rms-card rms-table-card">
                <div className="rms-card__heading"><div><h2>Recently registered candidates</h2><p>Latest candidate profiles and application stages</p></div><button className="rms-link-button" type="button" onClick={() => setSection('Candidate Management')}>View all <span>→</span></button></div>
                <CandidateTable rows={candidates.slice(0, 5)} onSelect={openCandidate} />
              </section>
            </>
          )}

          {isPipeline && !loading && (
            <section className="rms-card rms-table-card">
              <div className="rms-card__heading"><div><h2>{section === 'Applications' ? 'Application pipeline' : 'All candidates'}</h2><p>{filteredCandidates.length} records · Select a candidate to review their profile</p></div><div className="rms-table-actions"><button className="rms-button rms-button--secondary" type="button" onClick={() => downloadCsv(filteredCandidates, 'rpsl-candidates.csv')}>Export CSV</button></div></div>
              <div className="rms-filters">
                <label className="rms-global-search"><Icon name="grid" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, ID, email or mobile" /></label>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by application stage">
                  <option>All stages</option>{stages.map((stage) => <option key={stage}>{stage}</option>)}
                </select>
              </div>
              <CandidateTable rows={section === 'Applications' ? filteredApplications : filteredCandidates} onSelect={openCandidate} />
            </section>
          )}

          {section === 'Vacancy Management' && !loading && (
            <section className="rms-card rms-table-card">
              <div className="rms-card__heading"><div><h2>Vacancy management</h2><p>Publish and manage open seafaring roles</p></div><button className="rms-button rms-button--primary" type="button" onClick={() => setShowVacancyForm(true)}>＋ Create vacancy</button></div>
              <div className="rms-vacancy-list">
                {vacancies.map((vacancy) => <article className="rms-vacancy-row" key={vacancy.id}>
                  <span className="rms-vacancy-icon"><Icon name="briefcase" /></span>
                  <div className="rms-vacancy-title"><small>{vacancy.vacancy_code || 'RPSL ROLE'} · {vacancy.department}</small><strong>{vacancy.job_title}</strong><span>{[vacancy.location || 'Location to be confirmed', vacancy.rank, vacancy.vessel_type, vacancy.joining_date && `Joining ${formatDate(vacancy.joining_date)}`].filter(Boolean).join(' · ')}</span></div>
                  <div><small>Open positions</small><strong>{vacancy.openings}</strong></div>
                  <div><small>Applications</small><strong>{vacancy.applications?.[0]?.count ?? 0}</strong></div>
                  <span className={`rms-status ${vacancyState(vacancy).tone}`}>{vacancyState(vacancy).label}</span>
                  {approvalOn && vacancy.approval_status === 'pending_approval'
                    ? approver ? <ApprovalBox vacancy={vacancy} onDecide={reviewVacancy} /> : <small className="rms-approval-note">With Main Admin</small>
                    : !approvalOn || approver || vacancy.status === 'Open'
                      ? <button className="rms-button rms-button--secondary" type="button" onClick={() => toggleVacancy(vacancy)}>{vacancy.status === 'Open' ? 'Close' : 'Publish'}</button>
                      : <button className="rms-button rms-button--secondary" type="button" onClick={() => submitVacancy(vacancy)}>Submit for approval</button>}
                </article>)}
                {vacancies.length === 0 && <EmptyState title="No vacancies yet" message="Create a vacancy to begin receiving applications." />}
              </div>
            </section>
          )}

          {hrSection && (
            <HRWorkspace
              section={hrSection}
              previewMode={previewMode}
              onNavigate={(key) => setSection(hrItems.find((item) => item.hrKey === key).label)}
            />
          )}

          {!hrSection && !['Dashboard', 'Candidate Management', 'Applications', 'Vacancy Management'].includes(section) && (
            <ModuleView section={section} previewMode={previewMode} rows={moduleRecords[section] || []} error={moduleErrors[section] || ''} loading={moduleLoading} onOpenFile={openPrivateFile} onVerify={updateDocumentVerification} onUpload={() => setShowUploadForm(true)} candidates={candidates} countStage={countStage} permissions={permissions} onTogglePermission={approver && approvalOn && !previewMode ? togglePermission : null} />
          )}
        </main>
      </div>

      {selected && <CandidateDrawer candidate={selected} onClose={() => setSelected(null)} onStageChange={changeStage} onSaveRemarks={saveRemarks} />}
      {showVacancyForm && <VacancyModal seafarer={seafarerOn} audience={audienceOn} needsApproval={approvalOn && !approver} onClose={() => setShowVacancyForm(false)} onSubmit={addVacancy} />}
      {showUploadForm && <FileUploadModal seafarer={seafarerOn} candidates={candidates} section={section} onClose={() => setShowUploadForm(false)} onSubmit={uploadCandidateFile} />}
      {toast && <div className="rms-toast" role="status">{toast}</div>}
    </section>
  )
}

function StatCard({ label, value, change, icon, tone }) {
  return <article className="rms-stat-card"><span className={`rms-stat-icon tone-${tone}`}><Icon name={icon} /></span><p>{label}</p><strong>{value}</strong><small>{change}</small></article>
}

function PipelineChart({ applications }) {
  const now = new Date()
  const weeklyApplications = Array.from({ length: 8 }, (_, index) => {
    const start = new Date(now)
    start.setDate(now.getDate() - (8 - index) * 7)
    const end = new Date(start)
    end.setDate(start.getDate() + 7)
    return applications.filter((application) => {
      const appliedAt = new Date(application.appliedAt)
      return appliedAt >= start && appliedAt < end
    })
  })
  const totalSeries = weeklyApplications.map((week) => week.length)
  const shortlistedSeries = weeklyApplications.map((week) => week.filter((application) => ['Shortlisted', 'Interview Scheduled', 'Selected'].includes(application.stage)).length)
  const selectedSeries = weeklyApplications.map((week) => week.filter((application) => application.stage === 'Selected').length)
  const maximum = Math.max(4, ...totalSeries)
  const toPoints = (series) => series.map((value, index) => `${index * 70},${145 - (value / maximum) * 118}`).join(' ')
  const axisLabels = [maximum, Math.round(maximum * .75), Math.round(maximum * .5), Math.round(maximum * .25), 0]
  return <div className="rms-chart">
    <div className="rms-chart__y">{axisLabels.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}</div>
    <svg viewBox="0 0 500 165" preserveAspectRatio="none" role="img" aria-label="Recruitment pipeline trend chart">
      <defs><linearGradient id="pipeline-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#3979ed" stopOpacity=".18" /><stop offset="100%" stopColor="#3979ed" stopOpacity="0" /></linearGradient></defs>
      {[22, 56, 90, 124, 158].map((y) => <line key={y} x1="0" x2="500" y1={y} y2={y} stroke="#e9edf4" strokeDasharray="4 5" />)}
      <polygon points={`0,158 ${toPoints(totalSeries)} 490,158`} fill="url(#pipeline-fill)" />
      <polyline points={toPoints(totalSeries)} fill="none" stroke="#3478ee" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      <polyline points={toPoints(shortlistedSeries)} fill="none" stroke="#21a894" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <polyline points={toPoints(selectedSeries)} fill="none" stroke="#f59b45" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
    <div className="rms-chart__x"><span>Week 1</span><span>Week 2</span><span>Week 3</span><span>Week 4</span><span>Week 5</span><span>Week 6</span><span>Week 7</span><span>Week 8</span></div>
  </div>
}

function CandidateTable({ rows, onSelect }) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const firstRow = rows.length ? (currentPage - 1) * pageSize + 1 : 0
  const lastRow = Math.min(currentPage * pageSize, rows.length)
  const pageRows = rows.slice(firstRow - 1, lastRow)

  return <div className="rms-table-wrap"><table className="rms-table"><thead><tr><th>Candidate</th><th>Applied role</th><th>Stage</th><th>Location</th><th>Applied on</th><th /></tr></thead>
    <tbody>{pageRows.map((candidate) => <tr key={candidate.id} onClick={() => onSelect(candidate)}>
      <td><div className="rms-candidate-cell"><span>{candidate.full_name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><div><strong>{candidate.full_name}</strong><small>{candidate.candidate_code}</small></div></div></td>
      <td><strong>{candidate.role}</strong><small>{candidate.category}</small></td>
      <td><span className={`rms-status ${statusClass(candidate.stage)}`}>{candidate.stage}</span></td>
      <td>{candidate.city || '—'}</td><td>{formatDate(candidate.appliedAt)}</td><td><button className="rms-row-action" type="button" aria-label={`View ${candidate.full_name}`} onClick={(event) => { event.stopPropagation(); onSelect(candidate) }}>···</button></td>
    </tr>)}</tbody></table>
    {rows.length === 0 && <EmptyState title="No candidates found" message="Adjust your search or filters to see matching candidates." />}
    {rows.length > 0 && <div className="rms-table-pagination">
      <span>Showing {firstRow}-{lastRow} of {rows.length}</span>
      <label>Rows per page<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value="10">10</option><option value="25">25</option><option value="50">50</option><option value="100">100</option></select></label>
      <button type="button" className="rms-button rms-button--secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
      <span>Page {currentPage} of {pageCount}</span>
      <button type="button" className="rms-button rms-button--secondary" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
    </div>}
  </div>
}

function statusClass(status) {
  return `status-${String(status || '').toLowerCase().replaceAll(' ', '-').replaceAll('_', '-')}`
}

function CandidateDrawer({ candidate, onClose, onStageChange, onSaveRemarks }) {
  const [remarks, setRemarks] = useState(candidate.remarks || '')
  return <div className="rms-drawer-layer" role="dialog" aria-modal="true" aria-label={`Candidate profile: ${candidate.full_name}`}>
    <button className="rms-drawer-backdrop" type="button" onClick={onClose} aria-label="Close candidate profile" />
    <aside className="rms-drawer">
      <header><div><small>Candidate profile</small><h2>{candidate.full_name}</h2><span>{candidate.candidate_code}</span></div><button type="button" onClick={onClose} aria-label="Close">×</button></header>
      <div className="rms-drawer__identity"><span>{candidate.full_name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><div><strong>{candidate.role}</strong><small>{candidate.category} · {candidate.city || 'Location not provided'}</small></div></div>
      <section><h3>Contact information</h3><dl><div><dt>Email</dt><dd>{candidate.email || 'Not provided'}</dd></div><div><dt>Mobile</dt><dd>{candidate.mobile || 'Not provided'}</dd></div><div><dt>Qualification</dt><dd>{candidate.qualification || 'Not provided'}</dd></div><div><dt>Experience</dt><dd>{candidate.experience_months ? `${candidate.experience_months} months` : 'Not specified'}</dd></div><div><dt>Registered</dt><dd>{formatDate(candidate.created_at)}</dd></div></dl></section>
      <section><SeafarerInfo key={candidate.id} candidateId={candidate.id} /></section>
      <label className="rms-drawer__stage">Application stage<select value={candidate.stage} disabled={!candidate.applicationId} onChange={(event) => onStageChange(candidate, event.target.value)}>{[...(candidate.stage === 'Registered' ? ['Registered'] : []), ...stages].map((stage) => <option key={stage}>{stage}</option>)}</select></label>
      <label className="rms-drawer__remarks">Internal remarks<textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} placeholder="Add notes for the recruitment team" /></label>
      <button className="rms-button rms-button--primary rms-drawer__save" type="button" disabled={!candidate.applicationId} onClick={() => onSaveRemarks(candidate, remarks)}>Save remarks</button>
      <p className="rms-drawer__privacy">Sensitive identity documents are only available to authorized verification staff.</p>
    </aside>
  </div>
}

function ApprovalBox({ vacancy, onDecide }) {
  const [remarks, setRemarks] = useState('')
  return <div className="rms-approval">
    <p>{[vacancy.qualification, vacancy.salary_min && `Salary ${vacancy.salary_min}–${vacancy.salary_max || ''}`, vacancy.application_deadline && `Apply by ${formatDate(vacancy.application_deadline)}`, vacancy.required_documents?.length && `Documents: ${vacancy.required_documents.join(', ')}`].filter(Boolean).join(' · ')}</p>
    {vacancy.description && <p>{vacancy.description}</p>}
    <input value={remarks} onChange={(event) => setRemarks(event.target.value)} placeholder="Remark for the employee" aria-label={`Remark for ${vacancy.job_title}`} />
    <div>
      <button type="button" className="rms-button rms-button--primary" onClick={() => onDecide(vacancy, 'approved', remarks)}>Approve &amp; publish</button>
      <button type="button" className="rms-button rms-button--secondary" onClick={() => onDecide(vacancy, 'changes_requested', remarks)}>Request changes</button>
      <button type="button" className="rms-button rms-button--secondary" onClick={() => onDecide(vacancy, 'rejected', remarks)}>Reject</button>
    </div>
  </div>
}

function VacancyModal({ seafarer, audience, needsApproval, onClose, onSubmit }) {
  return <div className="rms-modal-layer" role="dialog" aria-modal="true" aria-label="Create vacancy">
    <button className="rms-drawer-backdrop" type="button" onClick={onClose} aria-label="Close vacancy form" />
    <form className="rms-modal" onSubmit={onSubmit}>
      <header><div><small>Recruitment</small><h2>Create a vacancy</h2></div><button type="button" onClick={onClose} aria-label="Close">×</button></header>
      <label>Job title<input required name="job_title" placeholder="e.g. GP Rating Trainee" /></label>
      <div className="rms-modal__row"><label>Department<select name="department"><option>Deck</option><option>Engine</option><option>Offshore</option><option>Support</option></select></label><label>Openings<input required min="1" type="number" name="openings" defaultValue="1" /></label></div>
      <label>Location<input name="location" placeholder="Vessel or port location" /></label>
      {audience && <label>Who can apply<select name="open_to" required><option value="">Select</option>{AUDIENCES.map((item) => <option key={item.value} value={item.value}>{audienceText(item.value)}</option>)}</select></label>}
      {seafarer && <>
        <div className="rms-modal__row"><label>Rank<select name="rank"><option value="">Select</option>{RANKS.map((rank) => <option key={rank}>{rank}</option>)}</select></label><label>Vessel type<select name="vessel_type"><option value="">Select</option>{VESSEL_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label></div>
        <label>Joining date<input type="date" name="joining_date" /></label>
      </>}
      <footer><button className="rms-button rms-button--secondary" type="button" onClick={onClose}>Cancel</button><button className="rms-button rms-button--primary" type="submit">{needsApproval ? 'Send for approval' : 'Publish vacancy'}</button></footer>
    </form>
  </div>
}

function FileUploadModal({ seafarer, candidates, section, onClose, onSubmit }) {
  const kind = section === 'CV Management' ? 'cv' : section === 'Selfie / Photo Gallery' ? 'photo' : 'document'
  const accept = kind === 'cv' ? '.pdf,.doc,.docx' : kind === 'photo' ? '.jpg,.jpeg,.png,.webp' : '.pdf,.jpg,.jpeg,.png,.webp'
  return <div className="rms-modal-layer" role="dialog" aria-modal="true" aria-label="Upload private candidate file">
    <button className="rms-drawer-backdrop" type="button" onClick={onClose} aria-label="Close upload form" />
    <form className="rms-modal" onSubmit={onSubmit}>
      <header><div><small>Private candidate storage</small><h2>Upload {kind === 'cv' ? 'CV' : kind === 'photo' ? 'photo' : 'document'}</h2></div><button type="button" onClick={onClose} aria-label="Close">×</button></header>
      <input type="hidden" name="kind" value={kind} />
      <label>Candidate<select name="candidate_id" required defaultValue=""><option value="" disabled>Select a candidate</option>{candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.full_name} · {candidate.candidate_code}</option>)}</select></label>
      {kind === 'document' && <label>Document category<select name="category" required defaultValue="Aadhaar Card">{['Aadhaar Card', 'PAN Card', 'Passport', 'Voter ID', 'Educational Certificate', 'Experience Certificate', 'Address Proof', 'Other', ...(seafarer ? SEAFARER_DOCUMENTS : [])].map((category) => <option key={category}>{category}</option>)}</select></label>}
      <label>Choose file<input name="file" type="file" accept={accept} required /></label>
      <p className="rms-upload-hint">{kind === 'photo' ? 'JPG, PNG or WebP · maximum 10 MB' : kind === 'cv' ? 'PDF or Word document · maximum 20 MB' : 'PDF, JPG, PNG or WebP · maximum 20 MB'} Files are private and access-controlled.</p>
      {!candidates.length && <p className="rms-upload-hint">Add a candidate profile before uploading files.</p>}
      <footer><button className="rms-button rms-button--secondary" type="button" onClick={onClose}>Cancel</button><button className="rms-button rms-button--primary" type="submit" disabled={!candidates.length}>Upload securely</button></footer>
    </form>
  </div>
}

function EmptyState({ title, message }) {
  return <div className="rms-empty"><span><Icon name="file" /></span><strong>{title}</strong><p>{message}</p></div>
}

function ModuleView({ section, previewMode, rows, error, loading, onOpenFile, onVerify, onUpload, candidates, countStage, permissions = [], onTogglePermission }) {
  const fileSection = ['CV Management', 'Document Management', 'Selfie / Photo Gallery', 'Document Verification'].includes(section)

  if (section === 'Reports & Analytics') {
    return <section className="rms-card rms-module-table"><div className="rms-card__heading"><div><h2>Recruitment reports</h2><p>Live totals from the current candidate and application records</p></div></div>
      <div className="rms-report-grid">{[
        ['Registered candidates', candidates.length],
        ['Applications', candidates.filter((candidate) => candidate.applicationId).length],
        ['New applications', countStage('New Application')],
        ['Interviews scheduled', countStage('Interview Scheduled')],
        ['Selected candidates', countStage('Selected')],
        ['Rejected applications', countStage('Rejected')],
      ].map(([label, count]) => <article key={label}><span>{label}</span><strong>{count}</strong></article>)}</div>
      <div className="rms-module__footer"><span>{previewMode ? 'Sample figures only; connect the Supabase backend for live reports.' : 'Use CSV export from Candidate Management for a detailed report.'}</span><button className="rms-button rms-button--secondary" type="button" onClick={() => downloadCsv(candidates, 'rpsl-recruitment-report.csv')}>Export candidate CSV</button></div>
    </section>
  }

  if (fileSection) {
    const verification = section === 'Document Verification'
    const photoGallery = section === 'Selfie / Photo Gallery'
    return <section className="rms-card rms-module-table">
      {error && <div className="rms-alert" role="alert">{error}</div>}
      <div className="rms-card__heading"><div><h2>{section}</h2><p>{rows.length} private file records · Access is restricted by role and row-level security</p></div><button className="rms-button rms-button--primary" type="button" onClick={onUpload}>＋ Upload file</button></div>
      {previewMode && <div className="rms-module__notice">Sample preview has no real CVs, identity documents, or candidate photos. Connect Supabase to use secure file storage.</div>}
      {loading ? <ShipLoader label="Loading private file records…" /> : rows.length === 0 ? <EmptyState title="No files uploaded" message="Candidate files will appear here after they are securely submitted." /> : photoGallery
        ? <div className="rms-photo-grid">{rows.map((row) => <article key={row.id}><div className="rms-photo-grid__placeholder"><Icon name="image" /></div><strong>{row.candidate?.full_name || 'Candidate'}</strong><small>{row.candidate?.candidate_code || 'ID unavailable'}</small><button className="rms-link-button" type="button" onClick={() => onOpenFile(row)}>Open private photo →</button></article>)}</div>
        : <div className="rms-table-wrap"><table className="rms-table"><thead><tr><th>Candidate</th><th>{section === 'CV Management' ? 'CV file' : 'Document'}</th><th>Uploaded</th>{section !== 'CV Management' && <th>Verification</th>}<th>Actions</th></tr></thead><tbody>
          {rows.map((row) => <tr key={row.id}>
            <td><strong>{row.candidate?.full_name || 'Candidate'}</strong><small>{row.candidate?.candidate_code || 'ID unavailable'} · {row.candidate?.mobile || ''}</small></td>
            <td><strong>{row.category || row.file_name}</strong><small>{row.file_name}</small></td>
            <td>{formatDate(row.uploaded_at)}</td>
            {section !== 'CV Management' && <td>{verification
              ? <select className="rms-verification-select" aria-label={`Set verification status for ${row.file_name}`} value={row.verification_status} onChange={(event) => onVerify(row, event.target.value)}><option>Pending</option><option>Verified</option><option>Rejected</option></select>
              : <span className={`rms-status ${row.verification_status === 'Verified' ? 'status-selected' : 'status-documents-pending'}`}>{row.verification_status || 'Photo'}</span>}</td>}
            <td><button className="rms-link-button" type="button" onClick={() => onOpenFile(row)}>Open securely →</button></td>
          </tr>)}
        </tbody></table></div>}
      <div className="rms-module__notice"><Icon name="shield" />Private files are delivered through short-lived signed links; do not copy links into public channels.</div>
    </section>
  }

  if (section === 'Notifications') {
    return <section className="rms-card rms-module-table">{error && <div className="rms-alert" role="alert">{error}</div>}<div className="rms-card__heading"><div><h2>Notifications</h2><p>Recent recruitment and account alerts</p></div></div>{rows.length ? <div className="rms-notification-list">{rows.map((row) => <article key={row.id}><span className="rms-notification-list__dot" /><div><strong>{row.title}</strong><p>{row.message}</p><small>{formatDate(row.created_at)}</small></div></article>)}</div> : <EmptyState title="No notifications" message="New system notifications will appear here." />}</section>
  }

  if (section === 'Activity Logs') {
    return <section className="rms-card rms-module-table">{error && <div className="rms-alert" role="alert">{error}</div>}<div className="rms-card__heading"><div><h2>Activity logs</h2><p>Audit trail of recorded application changes</p></div></div>{rows.length ? <div className="rms-table-wrap"><table className="rms-table"><thead><tr><th>Activity</th><th>Record type</th><th>Record ID</th><th>Time</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.action.replaceAll('_', ' ')}</td><td>{row.record_type}</td><td>{row.record_id || '—'}</td><td>{formatDate(row.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState title="No activity recorded" message="Application status and remark changes are recorded here." />}</section>
  }

  if (section === 'Admin & Employee Management') {
    return <section className="rms-card rms-module-table">{error && <div className="rms-alert" role="alert">{error}</div>}<div className="rms-card__heading"><div><h2>Admin & employee management</h2><p>Account roles and status; create staff accounts through the trusted Supabase admin console</p></div></div>{rows.length ? <div className="rms-table-wrap"><table className="rms-table"><thead><tr><th>Employee</th><th>Email</th><th>Role</th><th>Account</th>{onTogglePermission && <th>Recruitment access</th>}</tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.full_name || '—'}</td><td>{row.email}</td><td><span className="rms-status status-shortlisted">{row.role.replaceAll('_', ' ')}</span></td><td>{row.is_active ? 'Active' : 'Disabled'}</td>{onTogglePermission && <td>{row.role === 'employee' ? [['recruitment', 'Vacancies & CVs'], ['documents', 'Verify documents']].map(([key, label]) => <label className="rms-permission" key={key}><input type="checkbox" checked={Boolean(permissions.find((item) => item.profile_id === row.id)?.[key])} onChange={() => onTogglePermission(row.id, key)} />{label}</label>) : '—'}</td>}</tr>)}</tbody></table></div> : <EmptyState title="No staff accounts found" message="Provision staff accounts through Supabase Auth, then assign a role in the profiles table." />}</section>
  }

  const title = section === 'My Profile' ? 'My Profile' : section
  const description = section === 'Settings'
    ? 'Workspace preferences and security configuration are managed in Supabase and GitHub Actions.'
    : 'Manage this workspace using authorized recruitment records.'
  return <section className="rms-card rms-module-card"><span className="rms-module-card__icon"><Icon name={sidebarItems.find((item) => item.label === section)?.icon || 'grid'} /></span><h2>{title}</h2><p>{previewMode ? 'This preview uses sample information only. Connect Supabase to load private records.' : description}</p><div className="rms-module-card__note"><Icon name="shield" /><span>Private candidate information is protected by authenticated access and database row-level security.</span></div></section>
}
