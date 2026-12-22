import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDateTime, formatDay, formatTime } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'

const tabs = ['Pending', 'Approved', 'Rejected', 'Withdrawn', 'All']
const statusTone = { Pending: 'late', Approved: 'present', Rejected: 'absent', Withdrawn: 'none' }
// "" = let the database derive Present / Late / Half Day / Missing Punch Out
// from office settings, the same way punching does.
const statusOverrides = ['', 'Present', 'Late', 'Half Day']

export default function HRCorrections({ timeZone, currentEmployeeId }) {
  const [tab, setTab] = useState('Pending')
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [version, setVersion] = useState(0)
  const [comments, setComments] = useState({})
  const [overrides, setOverrides] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let active = true
    let query = supabase
      .from('attendance_correction_requests')
      .select('id,employee_id,attendance_date,requested_punch_in,requested_punch_out,reason,status,reviewer_comments,reviewed_at,created_at,employee:employee_profiles(full_name,employee_code,department:departments(name))')
    if (tab !== 'All') query = query.eq('status', tab)
    query = query.order(tab === 'Pending' ? 'attendance_date' : 'created_at', { ascending: tab === 'Pending' }).limit(200)
    query.then(({ data, error }) => {
      if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load correction requests.') : '', rows: data || [] })
    })
    return () => { active = false }
  }, [tab, version])

  function changeTab(next) {
    setTab(next)
    setState((current) => ({ ...current, loading: true }))
  }

  async function decide(row, status) {
    const comment = (comments[row.id] || '').trim()
    if (status === 'Rejected' && !comment) {
      setNotice({ tone: 'error', text: 'Add a comment explaining why the request is rejected.' })
      return
    }
    setBusyId(row.id)
    setNotice(null)
    try {
      const { error } = await supabase.rpc('decide_correction_request', {
        p_request_id: row.id,
        p_status: status,
        p_comments: comment || null,
        p_attendance_status: status === 'Approved' ? overrides[row.id] || null : null,
      })
      if (error) setNotice({ tone: 'error', text: errorMessage(error) })
      else {
        setNotice({ tone: 'success', text: status === 'Approved'
          ? `Approved. ${row.employee?.full_name}'s attendance for ${formatDay(row.attendance_date)} was updated and logged.`
          : `Rejected. ${row.employee?.full_name} has been notified.` })
        setVersion((value) => value + 1)
      }
    } catch (error) {
      setNotice({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <article className="att-card">
      <div className="att-card__head">
        <div><h2>Attendance correction requests</h2><p>Sent by employees for missed or wrong punches. Times in {timeZone}.</p></div>
      </div>
      <nav className="att-tabs hr-tabs" aria-label="Correction request status">
        {tabs.map((item) => <button type="button" key={item} className={tab === item ? 'is-active' : ''} aria-pressed={tab === item} onClick={() => changeTab(item)}>{item}</button>)}
      </nav>
      <Message tone={notice?.tone}>{notice?.text}</Message>
      <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>

      {state.loading ? <Loading>Loading correction requests…</Loading> : state.rows.length ? (
        <div className="att-table-wrap">
          <table className="att-table">
            <thead><tr><th>Employee</th><th>Date</th><th>Requested times</th><th>Reason</th><th>{tab === 'Pending' ? 'Decision' : 'Status'}</th></tr></thead>
            <tbody>
              {state.rows.map((row) => {
                const own = row.employee_id === currentEmployeeId
                return (
                  <tr key={row.id}>
                    <td><strong>{row.employee?.full_name}</strong><small>{row.employee?.employee_code}{row.employee?.department?.name ? ` · ${row.employee.department.name}` : ''}</small></td>
                    <td>{formatDay(row.attendance_date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}<small>Sent {formatDateTime(row.created_at, timeZone)}</small></td>
                    <td>{formatTime(row.requested_punch_in, timeZone)} – {row.requested_punch_out ? formatTime(row.requested_punch_out, timeZone) : 'no punch-out'}</td>
                    <td className="hr-note">{row.reason}{row.reviewer_comments && <small>HR: {row.reviewer_comments}</small>}</td>
                    <td>
                      {row.status === 'Pending' ? (own ? <small>Your own request — another HR user must decide it.</small> : (
                        <div className="hr-decision">
                          <input className="att-input" placeholder="Comment (required to reject)" value={comments[row.id] || ''} onChange={(event) => setComments((current) => ({ ...current, [row.id]: event.target.value }))} aria-label={`Comment for ${row.employee?.full_name}`} />
                          <select className="att-input" value={overrides[row.id] || ''} onChange={(event) => setOverrides((current) => ({ ...current, [row.id]: event.target.value }))} aria-label="Attendance status on approval">
                            {statusOverrides.map((value) => <option key={value} value={value}>{value ? `Mark as ${value}` : 'Status from office rules'}</option>)}
                          </select>
                          <div>
                            <button type="button" className="att-btn att-btn--success att-btn--small" disabled={busyId === row.id} onClick={() => decide(row, 'Approved')}>Approve</button>
                            <button type="button" className="att-btn att-btn--secondary att-btn--small" disabled={busyId === row.id} onClick={() => decide(row, 'Rejected')}>Reject</button>
                          </div>
                        </div>
                      )) : <span className={`att-chip att-chip--${statusTone[row.status]}`}>{row.status}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title={`No ${tab === 'All' ? '' : `${tab.toLowerCase()} `}correction requests`} />}
    </article>
  )
}
