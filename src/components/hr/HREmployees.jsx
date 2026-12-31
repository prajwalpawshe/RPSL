import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { downloadText, errorMessage, formatDay, toCsv } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'

const statuses = ['Active', 'On Leave', 'Suspended', 'Exited']
const statusTone = { Active: 'present', 'On Leave': 'leave', Suspended: 'late', Exited: 'none' }
const roleLabels = { hr_manager: 'HR manager', hr_admin: 'HR admin', super_admin: 'Super admin', admin: 'Admin', company_admin: 'Company admin' }
const statusNames = { Suspended: 'On hold', Exited: 'Removed' }
const pageSize = 25
const e164 = /^\+[1-9]\d{7,14}$/

function normalisePhone(value) {
  return String(value || '').replace(/[\s\-().]/g, '')
}

// supabase.functions.invoke wraps HTTP errors; the JSON body has the message.
async function functionErrorMessage(error) {
  try {
    const body = await error.context.json()
    if (body?.error) return body.error
  } catch {
    // not JSON
  }
  return errorMessage(error, 'The request failed.')
}

const portalUrl = () => `${window.location.origin}${import.meta.env.BASE_URL}`

export default function HREmployees({ departments }) {
  const [state, setState] = useState({ loading: true, error: '', rows: [], roles: {} })
  const [version, setVersion] = useState(0)
  const [features, setFeatures] = useState({ sms: false, whatsapp: false, canGrantHr: false, loaded: false })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('current')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null) // employee row, or 'new'
  const [messaging, setMessaging] = useState(null)
  const [notice, setNotice] = useState(null)
  const [userId, setUserId] = useState(null)
  const [changing, setChanging] = useState(null)

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => { if (active) setUserId(data?.session?.user?.id || null) })
    return () => { active = false }
  }, [])

  // What the onboarding function can do for this user (Twilio, HR grants).
  useEffect(() => {
    let active = true
    supabase.functions.invoke('invite-employee', { body: { action: 'status' } })
      .then(({ data }) => { if (active && data) setFeatures({ ...data, loaded: true }) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      const { data, error } = await supabase
        .from('employee_profiles')
        .select('id,user_id,employee_code,full_name,work_email,phone,designation,joining_date,employment_status,department_id,department:departments(name)')
        .order('full_name')
      if (error) return { loading: false, error: errorMessage(error, 'Unable to load employees.'), rows: [], roles: {} }
      const ids = (data || []).map((row) => row.user_id)
      const roleResult = ids.length ? await supabase.from('profiles').select('id,role').in('id', ids) : { data: [] }
      const roles = Object.fromEntries((roleResult.data || []).map((profile) => [profile.id, profile.role]))
      return { loading: false, error: '', rows: data || [], roles }
    }
    load()
      .then((next) => { if (active) setState(next) })
      .catch((error) => { if (active) setState({ loading: false, error: errorMessage(error), rows: [], roles: {} }) })
    return () => { active = false }
  }, [version])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return state.rows.filter((row) => (!statusFilter || (statusFilter === 'current' ? row.employment_status !== 'Exited' : row.employment_status === statusFilter))
      && (!departmentFilter || row.department_id === departmentFilter)
      && (!term || `${row.full_name} ${row.employee_code} ${row.work_email} ${row.phone || ''} ${row.designation || ''}`.toLowerCase().includes(term)))
  }, [state.rows, search, statusFilter, departmentFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const messagingAvailable = features.sms || features.whatsapp
  const hrCount = state.rows.filter((row) => ['hr_manager', 'hr_admin'].includes(state.roles[row.user_id])).length

  async function changeStatus(row, status) {
    const question = {
      Suspended: `Put ${row.full_name} on hold? They cannot use the portal until you reactivate them.`,
      Exited: `Remove ${row.full_name}? They lose access. Their attendance and leave history is kept.`,
      Active: `Reactivate ${row.full_name}? They can sign in again.`,
    }[status]
    if (!window.confirm(question)) return
    setNotice(null)
    setChanging(row.id)
    try {
      const { error } = await supabase.from('employee_profiles').update({ employment_status: status }).eq('id', row.id)
      if (error) setNotice({ tone: 'error', text: errorMessage(error) })
      else saved({ Suspended: `${row.full_name} is on hold.`, Exited: `${row.full_name} was removed.`, Active: `${row.full_name} is active again.` }[status])
    } catch (requestError) {
      setNotice({ tone: 'error', text: errorMessage(requestError) })
    } finally {
      setChanging(null)
    }
  }

  function exportCsv() {
    downloadText(toCsv([
      { label: 'Employee code', value: (row) => row.employee_code },
      { label: 'Name', value: (row) => row.full_name },
      { label: 'Work email', value: (row) => row.work_email },
      { label: 'Phone', value: (row) => row.phone },
      { label: 'Department', value: (row) => row.department?.name },
      { label: 'Designation', value: (row) => row.designation },
      { label: 'Access', value: (row) => roleLabels[state.roles[row.user_id]] || 'Employee' },
      { label: 'Joining date', value: (row) => row.joining_date },
      { label: 'Status', value: (row) => row.employment_status },
    ], filtered), 'rpsl-employees.csv')
  }

  function saved(text, tone = 'success') {
    setEditing(null)
    setMessaging(null)
    setNotice({ tone, text })
    setVersion((value) => value + 1)
  }

  return (
    <article className="att-card">
      <div className="att-card__head">
        <div>
          <h2>Employee directory</h2>
          <p>{filtered.length} of {state.rows.length} people · {hrCount} with HR access · {messagingAvailable ? `Twilio ${[features.sms && 'SMS', features.whatsapp && 'WhatsApp'].filter(Boolean).join(' + ')} connected` : 'SMS not configured'}</p>
        </div>
        <div className="hr-actions">
          <button type="button" className="att-btn att-btn--secondary" onClick={exportCsv} disabled={!filtered.length}>Export CSV</button>
          <button type="button" className="att-btn att-btn--primary" onClick={() => { setNotice(null); setEditing('new') }}>＋ Add {features.canGrantHr ? 'employee or HR' : 'employee'}</button>
        </div>
      </div>
      <Message tone={notice?.tone}>{notice?.text}</Message>
      <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>
      <div className="att-toolbar">
        <input className="att-input" type="search" placeholder="Search name, code, email…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Search employees" />
        <select className="att-input" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }} aria-label="Filter by status">
          <option value="current">Current (not removed)</option>
          <option value="">All statuses</option>
          {statuses.map((status) => <option key={status} value={status}>{statusNames[status] || status}</option>)}
        </select>
        <select className="att-input" value={departmentFilter} onChange={(event) => { setDepartmentFilter(event.target.value); setPage(1) }} aria-label="Filter by department">
          <option value="">All departments</option>
          {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
        </select>
      </div>

      {state.loading ? <Loading>Loading employees…</Loading> : pageRows.length ? (
        <>
          <div className="att-table-wrap">
            <table className="att-table">
              <thead><tr><th>Employee</th><th>Department</th><th>Designation</th><th>Joined</th><th>Status</th><th /></tr></thead>
              <tbody>
                {pageRows.map((row) => {
                  const role = state.roles[row.user_id]
                  // HR and staff accounts can only be held or removed by an administrator.
                  const canChange = row.user_id !== userId && (features.canGrantHr || !role || role === 'employee')
                  const blocked = row.employment_status === 'Suspended' || row.employment_status === 'Exited'
                  return (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.full_name}</strong>
                        {roleLabels[role] && <span className="hr-role">{roleLabels[role]}</span>}
                        <small>{row.employee_code} · {row.work_email}</small>
                      </td>
                      <td>{row.department?.name || '—'}</td>
                      <td>{row.designation || '—'}</td>
                      <td>{row.joining_date ? formatDay(row.joining_date) : '—'}</td>
                      <td><span className={`att-chip att-chip--${statusTone[row.employment_status]}`}>{statusNames[row.employment_status] || row.employment_status}</span></td>
                      <td>
                        <div className="hr-actions">
                          {messagingAvailable && row.employment_status === 'Active' && (
                            <button type="button" className="att-btn att-btn--secondary att-btn--small" title={row.phone ? 'Send a sign-in reminder' : 'Add a mobile number first'} disabled={!e164.test(normalisePhone(row.phone))} onClick={() => { setNotice(null); setMessaging(row) }}>Message</button>
                          )}
                          <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => { setNotice(null); setEditing(row) }}>Edit</button>
                          {canChange && blocked && (
                            <button type="button" className="att-btn att-btn--primary att-btn--small" disabled={changing === row.id} onClick={() => changeStatus(row, 'Active')}>Reactivate</button>
                          )}
                          {canChange && !blocked && (
                            <button type="button" className="att-btn att-btn--secondary att-btn--small" disabled={changing === row.id} onClick={() => changeStatus(row, 'Suspended')}>Hold</button>
                          )}
                          {canChange && row.employment_status !== 'Exited' && (
                            <button type="button" className="att-btn att-btn--secondary att-btn--small hr-remove" disabled={changing === row.id} onClick={() => changeStatus(row, 'Exited')}>Remove</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <div className="hr-pagination">
              <button type="button" className="att-btn att-btn--secondary att-btn--small" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
              <span>Page {currentPage} of {pageCount}</span>
              <button type="button" className="att-btn att-btn--secondary att-btn--small" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
            </div>
          )}
        </>
      ) : <EmptyState title={state.rows.length ? 'No employees match these filters' : 'No employees yet'}>{state.rows.length ? 'Change the search or filters.' : 'Use “Add employee” to send the first invitation.'}</EmptyState>}

      {editing === 'new' && <InviteModal departments={departments} features={features} onClose={() => setEditing(null)} onSaved={saved} />}
      {editing && editing !== 'new' && <EditEmployeeModal employee={editing} role={state.roles[editing.user_id]} canGrantHr={features.canGrantHr} departments={departments} onClose={() => setEditing(null)} onSaved={saved} />}
      {messaging && <MessageModal employee={messaging} features={features} onClose={() => setMessaging(null)} onSaved={saved} />}
    </article>
  )
}

function ChannelPicker({ features, value, onChange }) {
  return (
    <div className="hr-segment" role="radiogroup" aria-label="Message channel">
      {features.sms && <button type="button" role="radio" aria-checked={value === 'sms'} className={value === 'sms' ? 'is-active' : ''} onClick={() => onChange('sms')}>SMS</button>}
      {features.whatsapp && <button type="button" role="radio" aria-checked={value === 'whatsapp'} className={value === 'whatsapp' ? 'is-active' : ''} onClick={() => onChange('whatsapp')}>WhatsApp</button>}
    </div>
  )
}

function describeResult(data, email) {
  const parts = [`Invitation email sent to ${email}.`]
  if (data?.role && data.role !== 'employee') parts.push(`HR access granted (${roleLabels[data.role] || data.role}).`)
  if (data?.message?.sent) parts.push(`${data.message.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} sent.`)
  if (data?.message && !data.message.sent) parts.push(`Message not sent: ${data.message.error}`)
  for (const warning of data?.warnings || []) parts.push(warning)
  const tone = (data?.message && !data.message.sent) || data?.warnings?.length ? 'warn' : 'success'
  return { text: parts.join(' '), tone }
}

function InviteModal({ departments, features, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [access, setAccess] = useState('employee')
  const [sendMessage, setSendMessage] = useState(features.sms || features.whatsapp)
  const [channel, setChannel] = useState(features.sms ? 'sms' : 'whatsapp')
  const messagingAvailable = features.sms || features.whatsapp

  async function submit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const body = Object.fromEntries(['email', 'full_name', 'employee_code', 'phone', 'department_id', 'designation', 'joining_date', 'hr_role']
      .map((key) => [key, String(form.get(key) || '').trim()]))
    body.phone = normalisePhone(body.phone)
    if (!body.email || !body.full_name || !body.employee_code) {
      setError('Work email, full name and employee code are required.')
      return
    }
    if (body.phone && !e164.test(body.phone)) {
      setError('Enter the mobile number with country code, e.g. +919876543210.')
      return
    }
    const wantsMessage = messagingAvailable && sendMessage
    if (wantsMessage && !body.phone) {
      setError('Add a mobile number, or untick the welcome message.')
      return
    }
    Object.assign(body, {
      action: 'invite',
      access,
      send_message: wantsMessage,
      channel: wantsMessage ? channel : undefined,
      redirect_to: `${portalUrl()}?invite=1`,
    })
    setBusy(true)
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('invite-employee', { body })
      if (invokeError) {
        setError(await functionErrorMessage(invokeError))
        return
      }
      const result = describeResult(data, body.email)
      onSaved(result.text, result.tone)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="att-modal" role="dialog" aria-modal="true" aria-labelledby="invite-title">
      <form className="att-modal__panel att-form" onSubmit={submit} noValidate>
        <h2 id="invite-title">Add {access === 'hr' ? 'HR user' : 'employee'}</h2>
        <p>An invitation email is sent from Supabase Auth. Nobody can register themselves.</p>

        {features.canGrantHr && (
          <div className="hr-segment hr-segment--wide" role="radiogroup" aria-label="Access">
            <button type="button" role="radio" aria-checked={access === 'employee'} className={access === 'employee' ? 'is-active' : ''} onClick={() => setAccess('employee')}>
              <strong>Employee</strong><small>Attendance, leave, profile</small>
            </button>
            <button type="button" role="radio" aria-checked={access === 'hr'} className={access === 'hr' ? 'is-active' : ''} onClick={() => setAccess('hr')}>
              <strong>HR</strong><small>Employee portal + HR workspace</small>
            </button>
          </div>
        )}

        <div className="att-form__grid">
          <label>Full name *<input name="full_name" required autoComplete="off" /></label>
          <label>Employee code *<input name="employee_code" required placeholder="e.g. RPSL-E-014" /></label>
          <label>Work email *<input name="email" type="email" required autoComplete="off" /></label>
          <label>Mobile (with country code){sendMessage && messagingAvailable ? ' *' : ''}<input name="phone" type="tel" placeholder="+91 98765 43210" /></label>
          <label>Department
            <select name="department_id" defaultValue="">
              <option value="">Not assigned</option>
              {departments.filter((department) => department.is_active).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
          </label>
          <label>Designation<input name="designation" placeholder={access === 'hr' ? 'e.g. HR Executive' : ''} /></label>
          <label>Joining date<input name="joining_date" type="date" /></label>
          {access === 'hr' && (
            <label>HR role
              <select name="hr_role" defaultValue="hr_manager">
                <option value="hr_manager">HR manager</option>
                <option value="hr_admin">HR admin</option>
              </select>
            </label>
          )}
        </div>

        {messagingAvailable ? (
          <div className="hr-message-option">
            <label className="att-form__check"><input type="checkbox" checked={sendMessage} onChange={(event) => setSendMessage(event.target.checked)} />Send a welcome message with sign-in steps</label>
            {sendMessage && <ChannelPicker features={features} value={channel} onChange={setChannel} />}
          </div>
        ) : features.loaded && <Message tone="info">SMS/WhatsApp is off. Add the Twilio secrets in Supabase to send welcome messages.</Message>}

        {!departments.length && <Message tone="info">Tip: add departments under Office Settings.</Message>}
        <Message tone="error">{error}</Message>
        <div className="att-form__actions">
          <button type="button" className="att-btn att-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="att-btn att-btn--primary" disabled={busy}>{busy ? 'Sending invitation…' : 'Send invitation'}</button>
        </div>
      </form>
    </div>
  )
}

function MessageModal({ employee, features, onClose, onSaved }) {
  const [channel, setChannel] = useState(features.sms ? 'sms' : 'whatsapp')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const phone = normalisePhone(employee.phone)

  async function send() {
    setBusy(true)
    setError('')
    try {
      const { error: invokeError } = await supabase.functions.invoke('invite-employee', {
        body: { action: 'message', employee_id: employee.id, channel, portal_url: portalUrl() },
      })
      if (invokeError) setError(await functionErrorMessage(invokeError))
      else onSaved(`${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} reminder sent to ${employee.full_name}.`)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="att-modal" role="dialog" aria-modal="true" aria-labelledby="message-title">
      <div className="att-modal__panel att-form">
        <h2 id="message-title">Send sign-in reminder</h2>
        <p>To {employee.full_name} at ••• {phone.slice(-4)}. The message has the portal link and their sign-in email, never a password.</p>
        <ChannelPicker features={features} value={channel} onChange={setChannel} />
        <Message tone="info">Limited to 3 messages per employee per hour. Every message is logged.</Message>
        <Message tone="error">{error}</Message>
        <div className="att-form__actions">
          <button type="button" className="att-btn att-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="att-btn att-btn--primary" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send'}</button>
        </div>
      </div>
    </div>
  )
}

function EditEmployeeModal({ employee, role, canGrantHr, departments, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const hrEditable = canGrantHr && ['employee', 'hr_manager', 'hr_admin'].includes(role)

  async function submit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const value = (key) => String(form.get(key) || '').trim()
    const update = {
      full_name: value('full_name'),
      employee_code: value('employee_code').toUpperCase(),
      phone: normalisePhone(value('phone')) || null,
      department_id: value('department_id') || null,
      designation: value('designation') || null,
      joining_date: value('joining_date') || null,
      employment_status: value('employment_status'),
    }
    if (!update.full_name || !update.employee_code) {
      setError('Full name and employee code are required.')
      return
    }
    if (update.phone && !e164.test(update.phone)) {
      setError('Enter the mobile number with country code, e.g. +919876543210.')
      return
    }
    if (update.employment_status === 'Exited' && employee.employment_status !== 'Exited'
      && !window.confirm(`Mark ${employee.full_name} as exited? They lose portal access immediately. Attendance history is kept.`)) return
    const nextAccess = hrEditable ? value('hr_access') : null
    setBusy(true)
    try {
      const { error: updateError } = await supabase.from('employee_profiles').update(update).eq('id', employee.id)
      if (updateError) {
        setError(/duplicate|unique/i.test(updateError.message) ? 'That employee code is already used.' : errorMessage(updateError))
        return
      }
      if (hrEditable && nextAccess !== (role === 'employee' ? '' : role)) {
        const { error: roleError } = await supabase.rpc('set_hr_access', { p_user_id: employee.user_id, p_role: nextAccess || null })
        if (roleError) {
          setError(`Details saved, but HR access was not changed: ${errorMessage(roleError)}`)
          return
        }
      }
      onSaved(`${update.full_name} was updated.`)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="att-modal" role="dialog" aria-modal="true" aria-labelledby="edit-title">
      <form className="att-modal__panel att-form" onSubmit={submit} noValidate>
        <h2 id="edit-title">Edit {employee.full_name}</h2>
        <p>{employee.work_email} · The sign-in email is changed in Supabase Auth, not here.</p>
        <div className="att-form__grid">
          <label>Full name *<input name="full_name" defaultValue={employee.full_name} required /></label>
          <label>Employee code *<input name="employee_code" defaultValue={employee.employee_code} required /></label>
          <label>Mobile (with country code)<input name="phone" type="tel" defaultValue={employee.phone || ''} placeholder="+91 98765 43210" /></label>
          <label>Department
            <select name="department_id" defaultValue={employee.department_id || ''}>
              <option value="">Not assigned</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}{department.is_active ? '' : ' (inactive)'}</option>)}
            </select>
          </label>
          <label>Designation<input name="designation" defaultValue={employee.designation || ''} /></label>
          <label>Joining date<input name="joining_date" type="date" defaultValue={employee.joining_date || ''} /></label>
          <label>Employment status
            <select name="employment_status" defaultValue={employee.employment_status}>
              {statuses.map((status) => <option key={status} value={status}>{statusNames[status] || status}</option>)}
            </select>
          </label>
          {hrEditable && (
            <label>HR access
              <select name="hr_access" defaultValue={role === 'employee' ? '' : role}>
                <option value="">None (employee only)</option>
                <option value="hr_manager">HR manager</option>
                <option value="hr_admin">HR admin</option>
              </select>
            </label>
          )}
        </div>
        {!hrEditable && roleLabels[role] && <Message tone="info">Access: {roleLabels[role]}. {canGrantHr ? 'Administrator roles are managed in the recruitment dashboard.' : 'Only an administrator can change HR access.'}</Message>}
        <Message tone="info">“On hold” and “Removed” block all access. “On Leave” blocks the employee portal only. Records are never deleted.</Message>
        <Message tone="error">{error}</Message>
        <div className="att-form__actions">
          <button type="button" className="att-btn att-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="att-btn att-btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  )
}
