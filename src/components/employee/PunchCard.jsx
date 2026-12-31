import { TabIcon } from '../BottomTabs.jsx'
import { useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDateTime, formatDuration, formatTime } from '../../lib/attendance.js'
import { Message, StatusChip } from '../attendance/AttendanceUI.jsx'
import { useNow } from './useEmployeeData.js'

// Punch times come from the database clock (punch_in()/punch_out()), never
// from this device.
export default function PunchCard({ today, timeZone, onChanged, compact = false }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const now = useNow(30000)

  const status = today?.day_status
  const loggedIn = status === 'Logged In'
  const completed = Boolean(today?.in_time && today?.out_time)
  // The database enforces the same 20 minutes; this only shows the button.
  const resumeLeft = completed ? Math.ceil(20 - (now - new Date(today.out_time).getTime()) / 60000) : 0
  const canResume = resumeLeft > 0
  const elapsed = loggedIn ? Math.floor((now - new Date(today.in_time).getTime()) / 60000) : null

  async function punch(kind) {
    setBusy(true)
    setMessage(null)
    try {
      const resuming = canResume && kind === 'in'
      const { data, error } = await supabase.rpc(kind === 'in' ? 'punch_in' : 'punch_out')
      if (error) {
        setMessage({ tone: 'error', text: errorMessage(error) })
        return
      }
      setMessage({
        tone: 'success',
        text: resuming
          ? `Punched in again. Your day continues from ${formatTime(data.punch_in, timeZone)}.`
          : kind === 'in'
          ? `Punched in at ${formatTime(data.punch_in, timeZone)}${data.status === 'Late' ? ' (marked late)' : ''}.`
          : `Punched out at ${formatTime(data.punch_out, timeZone)}. Worked ${formatDuration(data.total_working_minutes)}.`,
      })
      onChanged?.()
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className={`att-stat emp-punch${compact ? ' emp-punch--compact' : ''}`}>
      <p className="emp-punch__label"><span aria-hidden="true"><TabIcon name="attendance" /></span> Daily punching</p>
      {loggedIn && <>
        <p className="emp-punch__time">Punch in at: <b>{formatDateTime(today.in_time, timeZone)}</b></p>
        <small>Working for {formatDuration(elapsed)}</small>
        <button type="button" className="att-btn att-btn--danger" disabled={busy} onClick={() => punch('out')}>{busy ? 'Saving…' : 'Punch Out'}</button>
      </>}
      {completed && <>
        <p className="emp-punch__time">{formatTime(today.in_time, timeZone)} – {formatTime(today.out_time, timeZone)}</p>
        <small>Worked {formatDuration(today.working_minutes)} · <StatusChip status={status} /></small>
        {canResume ? <>
          <small>Punched out by mistake? Punch in again within {Math.min(resumeLeft, 20)} min and your hours count from {formatTime(today.in_time, timeZone)}.</small>
          <button type="button" className="att-btn att-btn--success" disabled={busy} onClick={() => punch('in')}>{busy ? 'Saving…' : 'Punch In Again'}</button>
        </> : <small className="emp-punch__done">Today's attendance is complete.</small>}
      </>}
      {!loggedIn && !completed && <>
        <p className="emp-punch__time">{status && status !== 'Absent' ? <StatusChip status={status} /> : 'You have not punched in today.'}</p>
        {['Leave', 'Holiday', 'Weekly Off'].includes(status) && <small>You can still punch in if you are working today.</small>}
        <button type="button" className="att-btn att-btn--success" disabled={busy} onClick={() => punch('in')}>{busy ? 'Saving…' : 'Punch In'}</button>
      </>}
      {message && <Message tone={message.tone}>{message.text}</Message>}
    </article>
  )
}
