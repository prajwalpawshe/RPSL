import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDay, formatTime } from '../../lib/attendance.js'
import { EmptyState, Loading, Message, StatCard, StatusChip } from '../attendance/AttendanceUI.jsx'

const attended = ['Present', 'Late', 'Half Day', 'Logged In']

export default function HROverview({ today, timeZone, onNavigate }) {
  const [state, setState] = useState({ loading: true, error: '', rows: [], pendingLeave: 0, pendingCorrections: 0, missing: 0 })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      // Flag yesterday's forgotten punch-outs before counting them.
      await supabase.rpc('flag_missing_punch_outs')
      const [day, pending, missing, corrections] = await Promise.all([
        supabase.rpc('get_attendance_day', { p_date: today }),
        supabase.from('leave_requests').select('id', { count: 'exact', head: true }).eq('status', 'Pending'),
        supabase.from('attendance_records').select('id', { count: 'exact', head: true }).eq('status', 'Missing Punch Out'),
        supabase.from('attendance_correction_requests').select('id', { count: 'exact', head: true }).eq('status', 'Pending'),
      ])
      if (!active) return
      const error = day.error || pending.error || missing.error || corrections.error
      setState({
        loading: false,
        error: error ? errorMessage(error, 'Unable to load today\'s attendance.') : '',
        rows: day.data || [],
        pendingLeave: pending.count || 0,
        missing: missing.count || 0,
        pendingCorrections: corrections.count || 0,
      })
    }
    load().catch((error) => { if (active) setState((current) => ({ ...current, loading: false, error: errorMessage(error) })) })
    return () => { active = false }
  }, [today, version])

  if (state.loading) return <Loading>Loading today's attendance…</Loading>

  const rows = state.rows
  const count = (statuses) => rows.filter((row) => statuses.includes(row.day_status)).length
  // Holidays and weekly offs are company-wide, so one such row means today is off.
  const nonWorkingToday = rows.some((row) => ['Weekly Off', 'Holiday'].includes(row.day_status))
  const notPunched = rows.filter((row) => !row.day_status || row.day_status === 'Absent')
  const checkedIn = rows.filter((row) => row.day_status === 'Logged In')

  return (
    <>
      <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>
      <p className="hr-date">{formatDay(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {timeZone}</p>
      <div className="att-stats">
        <StatCard label="Employees" value={rows.length} detail="Active, on leave or suspended" />
        <StatCard label="Present today" value={count(attended)} detail="Punched in today" />
        <StatCard label="Currently checked in" value={checkedIn.length} detail="Not yet punched out" />
        <StatCard label="Late arrivals" value={count(['Late'])} tone={count(['Late']) ? 'warn' : ''} detail="After the grace period" />
        <StatCard label="On approved leave" value={count(['Leave'])} detail="Today" />
        <StatCard label="Not punched in" value={nonWorkingToday ? 0 : notPunched.length} tone={notPunched.length && !nonWorkingToday ? 'danger' : ''} detail={nonWorkingToday ? 'Today is a holiday / weekly off' : 'Working day, no punch yet'} />
      </div>

      <div className="hr-columns">
        <article className="att-card">
          <div className="att-card__head"><div><h2>Needs attention</h2><p>Items waiting for HR</p></div></div>
          <ul className="emp-list">
            <li><div><strong>{state.pendingLeave} pending leave request{state.pendingLeave === 1 ? '' : 's'}</strong><small>Approve or reject with comments</small></div><button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => onNavigate?.('leaves')}>Review</button></li>
            <li><div><strong>{state.pendingCorrections} attendance correction request{state.pendingCorrections === 1 ? '' : 's'}</strong><small>Sent by employees for missed punches</small></div><button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => onNavigate?.('corrections')}>Review</button></li>
            <li><div><strong>{state.missing} missing punch-out{state.missing === 1 ? '' : 's'}</strong><small>Correct with a reason; originals are kept</small></div><button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => onNavigate?.('attendance')}>Open attendance</button></li>
          </ul>
        </article>
        <article className="att-card">
          <div className="att-card__head"><div><h2>Checked in now</h2><p>{checkedIn.length} employee{checkedIn.length === 1 ? '' : 's'}</p></div></div>
          {checkedIn.length ? (
            <ul className="emp-list">
              {checkedIn.map((row) => (
                <li key={row.employee_id}><div><strong>{row.full_name}</strong><small>{row.employee_code} · since {formatTime(row.in_time, timeZone)}</small></div><StatusChip status={row.day_status} /></li>
              ))}
            </ul>
          ) : <EmptyState title="Nobody is checked in" />}
        </article>
      </div>
    </>
  )
}
