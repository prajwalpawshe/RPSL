import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { addDays, errorMessage, formatDay, formatTime } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'
import { AttendanceTabs } from './MyAttendance.jsx'

const statusTone = { Pending: 'late', Approved: 'present', Rejected: 'absent', Withdrawn: 'none' }

// Employee asks HR to fix a day's punch times (forgot to punch, wrong time).
// HR approval applies the change through the audited correction function.
export default function MyCorrections({ today, timeZone, refresh, version }) {
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    let active = true
    supabase.from('attendance_correction_requests')
      .select('id,attendance_date,requested_punch_in,requested_punch_out,reason,status,reviewer_comments,created_at')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load correction requests.') : '', rows: data || [] })
      })
    return () => { active = false }
  }, [reload, version])

  async function submit(event) {
    event.preventDefault()
    setMessage(null)
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const date = String(form.get('date') || '')
    const punchIn = String(form.get('punch_in') || '')
    const punchOut = String(form.get('punch_out') || '')
    const reason = String(form.get('reason') || '').trim()
    if (!date || !punchIn || !reason) {
      setMessage({ tone: 'error', text: 'Choose the date, the correct punch-in time and a reason.' })
      return
    }
    if (date > today) {
      setMessage({ tone: 'error', text: 'You can only request corrections for today or earlier.' })
      return
    }
    // A punch-out earlier than the punch-in is read as the next morning.
    const outDate = punchOut && punchOut <= punchIn ? addDays(date, 1) : date
    setBusy(true)
    try {
      const { error } = await supabase.rpc('submit_correction_request', {
        p_attendance_date: date,
        p_punch_in_local: `${date}T${punchIn}`,
        p_punch_out_local: punchOut ? `${outDate}T${punchOut}` : null,
        p_reason: reason,
      })
      if (error) {
        setMessage({ tone: 'error', text: errorMessage(error) })
        return
      }
      formElement.reset()
      setMessage({ tone: 'success', text: 'Correction request sent to HR. You will get a notification when it is reviewed.' })
      setReload((value) => value + 1)
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  async function withdraw(row) {
    if (!window.confirm(`Withdraw your correction request for ${formatDay(row.attendance_date)}?`)) return
    const { error } = await supabase.rpc('withdraw_correction_request', { p_request_id: row.id })
    if (error) setMessage({ tone: 'error', text: errorMessage(error) })
    else {
      setMessage({ tone: 'success', text: 'Correction request withdrawn.' })
      setReload((value) => value + 1)
      refresh()
    }
  }

  return (
    <>
      <AttendanceTabs active="corrections" />
      <Message tone={message?.tone}>{message?.text}</Message>
      <div className="att-grid-2">
        <article className="att-card">
          <div className="att-card__head"><div><h2>Request a correction</h2><p>For a missed or wrong punch. Times are office time ({timeZone}).</p></div></div>
          <form className="att-form" onSubmit={submit}>
            <label>Date<input name="date" type="date" max={today} required /></label>
            <div className="att-form__grid">
              <label>Correct punch in<input name="punch_in" type="time" required /></label>
              <label>Correct punch out<input name="punch_out" type="time" /></label>
            </div>
            <label>Reason<textarea name="reason" maxLength={500} required placeholder="e.g. Forgot to punch out; left at 6:15 pm" /></label>
            <div className="att-form__actions"><button className="att-btn att-btn--primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send to HR'}</button></div>
          </form>
        </article>

        <article className="att-card">
          <div className="att-card__head"><div><h2>My correction requests</h2><p>HR approval updates your attendance</p></div></div>
          <Message tone="error">{state.error}</Message>
          {state.loading ? <Loading /> : state.rows.length ? (
            <div className="att-table-wrap">
              <table className="att-table">
                <thead><tr><th>Date</th><th>Requested</th><th>Reason</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {state.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDay(row.attendance_date)}</td>
                      <td>{formatTime(row.requested_punch_in, timeZone)} – {formatTime(row.requested_punch_out, timeZone)}</td>
                      <td className="hr-note">{row.reason}{row.reviewer_comments && <small>HR: {row.reviewer_comments}</small>}</td>
                      <td><span className={`att-chip att-chip--${statusTone[row.status]}`}>{row.status}</span></td>
                      <td>{row.status === 'Pending' && <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => withdraw(row)}>Withdraw</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No correction requests">Requests you send will appear here.</EmptyState>}
        </article>
      </div>
    </>
  )
}
