import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { downloadText, errorMessage, formatDay, toCsv } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'

const statuses = ['Active', 'On Leave', 'Suspended', 'Exited']
const statusTone = { Active: 'present', 'On Leave': 'leave', Suspended: 'late', Exited: 'none' }
const pageSize = 25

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

export default function HREmployees({ departments }) {
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [version, setVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('Active')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null) // employee row, or 'new'
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let active = true
    supabase
      .from('employee_profiles')
      .select('id,user_id,employee_code,full_name,work_email,phone,designation,joining_date,employment_status,department_id,department:departments(name)')
      .order('full_name')
      .then(({ data, error }) => {
        if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load employees.') : '', rows: data || [] })
      })
    return () => { active = false }
  }, [version])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return state.rows.filter((row) => (!statusFilter || row.employment_status === statusFilter)
      && (!departmentFilter || row.department_id === departmentFilter)
      && (!term || `${row.full_name} ${row.employee_code} ${row.work_email} ${row.phone || ''} ${row.designation || ''}`.toLowerCase().includes(term)))
  }, [state.rows, search, statusFilter, departmentFilter])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function exportCsv() {
    downloadText(toCsv([
      { label: 'Employee code', value: (row) => row.employee_code },
      { label: 'Name', value: (row) => row.full_name },
      { label: 'Work email', value: (row) => row.work_email },
      { label: 'Phone', value: (row) => row.phone },
      { label: 'Department', value: (row) => row.department?.name },
      { label: 'Designation', value: (row) => row.designation },
      { label: 'Joining date', value: (row) => row.joining_date },
      { label: 'Status', value: (row) => row.employment_status },
    ], filtered), 'rpsl-employees.csv')
  }

  function saved(text) {
    setEditing(null)
    setNotice({ tone: 'success', text })
    setVersion((value) => value + 1)
  }

  return (
    <article className="att-card">
      <div className="att-card__head">
        <div><h2>Employee directory</h2><p>{filtered.length} of {state.rows.length} employees</p></div>
        <div className="hr-actions">
          <button type="button" className="att-btn att-btn--secondary" onClick={exportCsv} disabled={!filtered.length}>Export CSV</button>
          <button type="button" className="att-btn att-btn--primary" onClick={() => { setNotice(null); setEditing('new') }}>＋ Add employee</button>
        </div>
      </div>
      <Message tone={notice?.tone}>{notice?.text}</Message>
      <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>
      <div className="att-toolbar">
        <input className="att-input" type="search" placeholder="Search name, code, email…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Search employees" />
        <select className="att-input" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }} aria-label="Filter by status">
          <option value="">All statuses</option>
          {statuses.map((status) => <option key={status}>{status}</option>)}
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
                {pageRows.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.full_name}</strong><small>{row.employee_code} · {row.work_email}</small></td>
                    <td>{row.department?.name || '—'}</td>
                    <td>{row.designation || '—'}</td>
                    <td>{row.joining_date ? formatDay(row.joining_date) : '—'}</td>
                    <td><span className={`att-chip att-chip--${statusTone[row.employment_status]}`}>{row.employment_status}</span></td>
                    <td><button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => { setNotice(null); setEditing(row) }}>Edit</button></td>
                  </tr>
                ))}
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

      {editing === 'new' && <InviteEmployeeModal departments={departments} onClose={() => setEditing(null)} onSaved={saved} />}
      {editing && editing !== 'new' && <EditEmployeeModal employee={editing} departments={departments} onClose={() => setEditing(null)} onSaved={saved} />}
    </article>
  )
}

function InviteEmployeeModal({ departments, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const body = Object.fromEntries(['email', 'full_name', 'employee_code', 'phone', 'department_id', 'designation', 'joining_date']
      .map((key) => [key, String(form.get(key) || '').trim()]))
    if (!body.email || !body.full_name || !body.employee_code) {
      setError('Work email, full name and employee code are required.')
      return
    }
    body.redirect_to = `${window.location.origin}${import.meta.env.BASE_URL}?invite=1`
    setBusy(true)
    try {
      const { error: invokeError } = await supabase.functions.invoke('invite-employee', { body })
      if (invokeError) {
        setError(await functionErrorMessage(invokeError))
        return
      }
      onSaved(`Invitation sent to ${body.email}. The employee sets a password from the email link, then signs in with the Employee tab.`)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="att-modal" role="dialog" aria-modal="true" aria-labelledby="invite-title">
      <form className="att-modal__panel att-form" onSubmit={submit} noValidate>
        <h2 id="invite-title">Add employee</h2>
        <p>An invitation email is sent from Supabase Auth. Employees cannot register themselves.</p>
        <div className="att-form__grid">
          <label>Full name *<input name="full_name" required autoComplete="off" /></label>
          <label>Employee code *<input name="employee_code" required placeholder="e.g. RPSL-E-014" /></label>
          <label>Work email *<input name="email" type="email" required autoComplete="off" /></label>
          <label>Phone<input name="phone" type="tel" /></label>
          <label>Department
            <select name="department_id" defaultValue="">
              <option value="">Not assigned</option>
              {departments.filter((department) => department.is_active).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
          </label>
          <label>Designation<input name="designation" /></label>
          <label>Joining date<input name="joining_date" type="date" /></label>
        </div>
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

function EditEmployeeModal({ employee, departments, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const value = (key) => String(form.get(key) || '').trim()
    const update = {
      full_name: value('full_name'),
      employee_code: value('employee_code').toUpperCase(),
      phone: value('phone') || null,
      department_id: value('department_id') || null,
      designation: value('designation') || null,
      joining_date: value('joining_date') || null,
      employment_status: value('employment_status'),
    }
    if (!update.full_name || !update.employee_code) {
      setError('Full name and employee code are required.')
      return
    }
    if (update.employment_status === 'Exited' && employee.employment_status !== 'Exited'
      && !window.confirm(`Mark ${employee.full_name} as exited? They lose portal access immediately. Attendance history is kept.`)) return
    setBusy(true)
    try {
      const { error: updateError } = await supabase.from('employee_profiles').update(update).eq('id', employee.id)
      if (updateError) {
        setError(/duplicate|unique/i.test(updateError.message) ? 'That employee code is already used.' : errorMessage(updateError))
        return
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
        <h2 id="edit-title">Edit employee</h2>
        <p>{employee.work_email} · The sign-in email is changed in Supabase Auth, not here.</p>
        <div className="att-form__grid">
          <label>Full name *<input name="full_name" defaultValue={employee.full_name} required /></label>
          <label>Employee code *<input name="employee_code" defaultValue={employee.employee_code} required /></label>
          <label>Phone<input name="phone" type="tel" defaultValue={employee.phone || ''} /></label>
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
              {statuses.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
        </div>
        <Message tone="info">Only “Active” employees can sign in to the employee portal. Records are never deleted.</Message>
        <Message tone="error">{error}</Message>
        <div className="att-form__actions">
          <button type="button" className="att-btn att-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="att-btn att-btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  )
}
