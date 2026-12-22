import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { downloadText, errorMessage, formatDay, monthStart, shiftMonth, toCsv } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'
import { openEmployeeDocument } from '../../lib/employeeAccess.js'

const tabs = ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'All', 'Calendar']
const statusTone = { Pending: 'late', Approved: 'present', Rejected: 'absent', Withdrawn: 'none' }

function dayCount(start, end) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1
}

export default function HRLeaves({ today, currentEmployeeId }) {
  const [tab, setTab] = useState('Pending')
  const [month, setMonth] = useState(monthStart(today))
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [version, setVersion] = useState(0)
  const [comments, setComments] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let active = true
    let query = supabase
      .from('leave_requests')
      .select('id,employee_id,start_date,end_date,reason,status,reviewer_comments,reviewed_at,created_at,document_path,employee:employee_profiles(full_name,employee_code,department:departments(name)),leave_type:leave_types(name,is_paid)')
    if (tab === 'Calendar') {
      const monthEnd = shiftMonth(month, 1)
      query = query.eq('status', 'Approved').lt('start_date', monthEnd).gte('end_date', month).order('start_date')
    } else {
      if (tab !== 'All') query = query.eq('status', tab)
      query = query.order(tab === 'Pending' ? 'start_date' : 'created_at', { ascending: tab === 'Pending' }).limit(200)
    }
    setState((current) => ({ ...current, loading: true }))
    query.then(({ data, error }) => {
      if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load leave requests.') : '', rows: data || [] })
    })
    return () => { active = false }
  }, [tab, month, version])

  async function decide(request, status) {
    const comment = (comments[request.id] || '').trim()
    if (status === 'Rejected' && !comment) {
      setNotice({ tone: 'error', text: 'Add a comment explaining why the request is rejected.' })
      return
    }
    setBusyId(request.id)
    setNotice(null)
    try {
      const { error } = await supabase.rpc('decide_leave_request', { p_request_id: request.id, p_status: status, p_comments: comment || null })
      if (error) setNotice({ tone: 'error', text: errorMessage(error) })
      else {
        setNotice({ tone: 'success', text: `${request.employee?.full_name}'s leave was ${status.toLowerCase()}.` })
        setVersion((value) => value + 1)
      }
    } catch (error) {
      setNotice({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  function exportCsv() {
    downloadText(toCsv([
      { label: 'Employee code', value: (row) => row.employee?.employee_code },
      { label: 'Name', value: (row) => row.employee?.full_name },
      { label: 'Department', value: (row) => row.employee?.department?.name },
      { label: 'Leave type', value: (row) => row.leave_type?.name },
      { label: 'From', value: (row) => row.start_date },
      { label: 'To', value: (row) => row.end_date },
      { label: 'Days', value: (row) => dayCount(row.start_date, row.end_date) },
      { label: 'Status', value: (row) => row.status },
      { label: 'Reason', value: (row) => row.reason },
      { label: 'HR comments', value: (row) => row.reviewer_comments },
    ], state.rows), tab === 'Calendar' ? `rpsl-approved-leave-${month.slice(0, 7)}.csv` : `rpsl-leave-${tab.toLowerCase()}.csv`)
  }

  return (
    <article className="att-card">
      <div className="att-card__head">
        <div><h2>Leave requests</h2><p>Employees cannot approve their own requests; HR cannot decide their own either.</p></div>
        <button type="button" className="att-btn att-btn--secondary" onClick={exportCsv} disabled={!state.rows.length}>Export CSV</button>
      </div>
      <nav className="att-tabs hr-tabs" aria-label="Leave request status">
        {tabs.map((item) => <button type="button" key={item} className={tab === item ? 'is-active' : ''} aria-pressed={tab === item} onClick={() => setTab(item)}>{item === 'Calendar' ? 'Leave calendar' : item}</button>)}
      </nav>
      {tab === 'Calendar' && (
        <div className="att-toolbar">
          <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
          <strong>{formatDay(month, { month: 'long', year: 'numeric' })}</strong>
          <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month">›</button>
        </div>
      )}
      <Message tone={notice?.tone}>{notice?.text}</Message>
      <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>

      {state.loading ? <Loading>Loading leave requests…</Loading> : state.rows.length ? (
        <div className="att-table-wrap">
          <table className="att-table">
            <thead><tr><th>Employee</th><th>Leave</th><th>Dates</th><th>Reason</th><th>{tab === 'Pending' ? 'Decision' : 'Status'}</th></tr></thead>
            <tbody>
              {state.rows.map((request) => {
                const own = request.employee_id === currentEmployeeId
                return (
                  <tr key={request.id}>
                    <td><strong>{request.employee?.full_name}</strong><small>{request.employee?.employee_code}{request.employee?.department?.name ? ` · ${request.employee.department.name}` : ''}</small></td>
                    <td>{request.leave_type?.name}<small>{request.leave_type?.is_paid ? 'Paid' : 'Unpaid'}</small></td>
                    <td>{formatDay(request.start_date)}{request.end_date !== request.start_date ? ` – ${formatDay(request.end_date)}` : ''}<small>{dayCount(request.start_date, request.end_date)} day(s)</small></td>
                    <td className="hr-note">{request.reason}{request.reviewer_comments && <small>HR: {request.reviewer_comments}</small>}{request.document_path && <button type="button" className="att-link" onClick={() => openEmployeeDocument(request.document_path).catch((error) => setNotice({ tone: 'error', text: errorMessage(error) }))}>View document</button>}</td>
                    <td>
                      {request.status === 'Pending' ? (own ? <small>Your own request — another HR user must decide it.</small> : (
                        <div className="hr-decision">
                          <input className="att-input" placeholder="Comment (required to reject)" value={comments[request.id] || ''} onChange={(event) => setComments((current) => ({ ...current, [request.id]: event.target.value }))} aria-label={`Comment for ${request.employee?.full_name}`} />
                          <div>
                            <button type="button" className="att-btn att-btn--success att-btn--small" disabled={busyId === request.id} onClick={() => decide(request, 'Approved')}>Approve</button>
                            <button type="button" className="att-btn att-btn--secondary att-btn--small" disabled={busyId === request.id} onClick={() => decide(request, 'Rejected')}>Reject</button>
                          </div>
                        </div>
                      )) : <span className={`att-chip att-chip--${statusTone[request.status]}`}>{request.status}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title={tab === 'Calendar' ? 'No approved leave this month' : `No ${tab === 'All' ? '' : `${tab.toLowerCase()} `}leave requests`} />}
    </article>
  )
}
