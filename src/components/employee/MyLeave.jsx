import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDay } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'
import { EMPLOYEE_BUCKET, LEAVE_DOCUMENT_MAX_BYTES, LEAVE_DOCUMENT_TYPES, openEmployeeDocument } from '../../lib/employeeAccess.js'
import { AttendanceTabs } from './MyAttendance.jsx'
import { useMyLeaveRequests } from './useEmployeeData.js'

const statusTone = { Pending: 'late', Approved: 'present', Rejected: 'absent', Withdrawn: 'none' }

function LeaveStatus({ status }) {
  return <span className={`att-chip att-chip--${statusTone[status] || 'none'}`}>{status}</span>
}

export default function MyLeave({ employee, today, version, refresh }) {
  const [types, setTypes] = useState({ list: [], error: '' })
  const [filter, setFilter] = useState('All')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const leave = useMyLeaveRequests(version)

  useEffect(() => {
    let active = true
    supabase.from('leave_types').select('id,name,code,is_paid').eq('is_active', true).order('name')
      .then(({ data, error }) => {
        if (active) setTypes({ list: data || [], error: error ? errorMessage(error, 'Unable to load leave types.') : '' })
      })
    return () => { active = false }
  }, [])

  async function submit(event) {
    event.preventDefault()
    setMessage(null)
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const start = String(form.get('start_date') || '')
    const end = String(form.get('end_date') || '')
    const reason = String(form.get('reason') || '').trim()
    if (!form.get('leave_type_id') || !start || !end || !reason) {
      setMessage({ tone: 'error', text: 'Choose a leave type, both dates and a reason.' })
      return
    }
    if (end < start) {
      setMessage({ tone: 'error', text: 'The end date cannot be before the start date.' })
      return
    }
    if (start < today) {
      setMessage({ tone: 'error', text: 'Leave cannot start in the past.' })
      return
    }
    const file = form.get('document')
    const hasFile = file instanceof File && file.size > 0
    if (hasFile && !LEAVE_DOCUMENT_TYPES.includes(file.type)) {
      setMessage({ tone: 'error', text: 'The document must be a PDF, JPG or PNG file.' })
      return
    }
    if (hasFile && file.size > LEAVE_DOCUMENT_MAX_BYTES) {
      setMessage({ tone: 'error', text: 'The document must be 10 MB or smaller.' })
      return
    }
    setBusy(true)
    try {
      const { data: request, error } = await supabase.rpc('submit_leave_request', {
        p_leave_type_id: form.get('leave_type_id'), p_start_date: start, p_end_date: end, p_reason: reason,
      })
      if (error) {
        setMessage({ tone: 'error', text: errorMessage(error) })
        return
      }
      formElement.reset()
      let documentNote = ''
      if (hasFile) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)
        const path = `${employee.id}/leave/${request.id}-${safeName}`
        const upload = await supabase.storage.from(EMPLOYEE_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
        const attach = upload.error ? upload : await supabase.rpc('attach_leave_document', { p_request_id: request.id, p_path: path })
        if (attach.error) {
          if (!upload.error) await supabase.storage.from(EMPLOYEE_BUCKET).remove([path])
          documentNote = ` The document could not be attached (${errorMessage(attach.error)}); send it to HR separately.`
        }
      }
      setMessage({ tone: documentNote ? 'warn' : 'success', text: `Leave request submitted. HR will review it.${documentNote}` })
      refresh()
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function withdraw(request) {
    if (!window.confirm(`Withdraw your ${request.leave_type?.name || 'leave'} request for ${formatDay(request.start_date)}?`)) return
    setMessage(null)
    const { error } = await supabase.rpc('withdraw_leave_request', { p_request_id: request.id })
    if (error) setMessage({ tone: 'error', text: errorMessage(error) })
    else {
      setMessage({ tone: 'success', text: 'Leave request withdrawn.' })
      refresh()
    }
  }

  const rows = filter === 'All' ? leave.requests : leave.requests.filter((request) => request.status === filter)

  return (
    <>
      <AttendanceTabs active="leave" />
      <Message tone={message?.tone}>{message?.text}</Message>
      <div className="att-grid-2">
        <article className="att-card">
          <div className="att-card__head"><div><h2>Apply for leave</h2><p>Your request goes to HR for approval.</p></div></div>
          <Message tone="error">{types.error}</Message>
          <form className="att-form" onSubmit={submit}>
            <label>Leave type
              <select name="leave_type_id" defaultValue="" required>
                <option value="" disabled>Select leave type</option>
                {types.list.map((type) => <option key={type.id} value={type.id}>{type.name}{type.is_paid ? '' : ' (unpaid)'}</option>)}
              </select>
            </label>
            <div className="att-form__grid">
              <label>From<input name="start_date" type="date" min={today} required /></label>
              <label>To<input name="end_date" type="date" min={today} required /></label>
            </div>
            <label>Reason<textarea name="reason" maxLength={500} required placeholder="Briefly explain the reason for leave" /></label>
            <label>Supporting document (optional)
              <input name="document" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" />
              <small>e.g. medical certificate · PDF, JPG or PNG up to 10 MB · visible only to you and HR</small>
            </label>
            <div className="att-form__actions"><button className="att-btn att-btn--primary" type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button></div>
          </form>
        </article>

        <article className="att-card">
          <div className="att-card__head">
            <div><h2>My leave requests</h2><p>Pending, approved, rejected and withdrawn</p></div>
            <select className="att-input" value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter leave requests">
              {['All', 'Pending', 'Approved', 'Rejected', 'Withdrawn'].map((status) => <option key={status}>{status}</option>)}
            </select>
          </div>
          <Message tone="error">{leave.error}</Message>
          {leave.loading ? <Loading /> : rows.length ? (
            <div className="att-table-wrap">
              <table className="att-table">
                <thead><tr><th>Type</th><th>Dates</th><th>Reason</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {rows.map((request) => (
                    <tr key={request.id}>
                      <td>{request.leave_type?.name}</td>
                      <td>{formatDay(request.start_date)}{request.end_date !== request.start_date ? ` – ${formatDay(request.end_date)}` : ''}</td>
                      <td>
                        {request.reason}
                        {request.reviewer_comments && <small>HR: {request.reviewer_comments}</small>}
                        {request.document_path && <button type="button" className="att-link" onClick={() => openEmployeeDocument(request.document_path).catch((error) => setMessage({ tone: 'error', text: errorMessage(error) }))}>View document</button>}
                      </td>
                      <td><LeaveStatus status={request.status} /></td>
                      <td>{request.status === 'Pending' && <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => withdraw(request)}>Withdraw</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No leave requests">{filter === 'All' ? 'Requests you submit will appear here.' : `No ${filter.toLowerCase()} requests.`}</EmptyState>}
        </article>
      </div>
    </>
  )
}
