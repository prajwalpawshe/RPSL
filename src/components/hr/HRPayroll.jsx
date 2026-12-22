import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { downloadText, errorMessage, formatDay, formatDuration, monthStart, toCsv } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'

const columns = [
  { label: 'Employee code', value: (row) => row.employee_code },
  { label: 'Name', value: (row) => row.full_name },
  { label: 'Department', value: (row) => row.department_name },
  { label: 'Designation', value: (row) => row.designation },
  { label: 'Status', value: (row) => row.employment_status },
  { label: 'Working days', value: (row) => row.working_days },
  { label: 'Present', value: (row) => row.present_days },
  { label: 'Late', value: (row) => row.late_days },
  { label: 'Half days', value: (row) => row.half_days },
  { label: 'Leave', value: (row) => row.leave_days },
  { label: 'Absent', value: (row) => row.absent_days },
  { label: 'Missing punch-out', value: (row) => row.missing_punch_out_days },
  { label: 'Holidays', value: (row) => row.holiday_days },
  { label: 'Weekly offs', value: (row) => row.weekly_off_days },
  { label: 'Worked minutes', value: (row) => row.total_working_minutes },
]

// Attendance totals per employee for a month: the input HR needs to run
// payroll. Salary rules (structure, deductions, LOP) are not configured yet,
// so no amounts are calculated here.
export default function HRPayroll({ today }) {
  const [month, setMonth] = useState(monthStart(today))
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    setState((current) => ({ ...current, loading: true }))
    supabase.rpc('get_attendance_summary', { p_month: month }).then(({ data, error }) => {
      if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load the monthly summary.') : '', rows: data || [] })
    })
    return () => { active = false }
  }, [month, version])

  const missing = state.rows.reduce((total, row) => total + row.missing_punch_out_days, 0)
  const inProgress = month === monthStart(today)

  return (
    <article className="att-card">
      <div className="att-card__head">
        <div><h2>Payroll — monthly attendance</h2><p>{formatDay(month, { month: 'long', year: 'numeric' })}{inProgress ? ' (month in progress, counted up to today)' : ''}</p></div>
        <div className="hr-actions">
          <input className="att-input" type="month" value={month.slice(0, 7)} max={today.slice(0, 7)} onChange={(event) => event.target.value && setMonth(`${event.target.value}-01`)} aria-label="Payroll month" />
          <button type="button" className="att-btn att-btn--primary" onClick={() => downloadText(toCsv(columns, state.rows), `rpsl-payroll-attendance-${month.slice(0, 7)}.csv`)} disabled={!state.rows.length}>Export for payroll</button>
        </div>
      </div>
      <Message tone="info">These are attendance inputs for payroll. Salary amounts, loss-of-pay and deductions are not calculated until RPSL confirms the pay rules.</Message>
      {missing > 0 && <Message tone="warn">{missing} missing punch-out day(s) this month. Correct them under Attendance before exporting.</Message>}
      <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>
      {state.loading ? <Loading>Calculating monthly totals…</Loading> : state.rows.length ? (
        <div className="att-table-wrap">
          <table className="att-table hr-payroll">
            <thead><tr><th>Employee</th><th>Working days</th><th>Present</th><th>Late</th><th>Half days</th><th>Leave</th><th>Absent</th><th>Missing out</th><th>Hol / Off</th><th>Worked</th></tr></thead>
            <tbody>
              {state.rows.map((row) => (
                <tr key={row.employee_id}>
                  <td><strong>{row.full_name}</strong><small>{row.employee_code}{row.department_name ? ` · ${row.department_name}` : ''}</small></td>
                  <td>{row.working_days}</td>
                  <td>{row.present_days}</td>
                  <td>{row.late_days}</td>
                  <td>{row.half_days}</td>
                  <td>{row.leave_days}</td>
                  <td className={row.absent_days ? 'hr-bad' : ''}>{row.absent_days}</td>
                  <td className={row.missing_punch_out_days ? 'hr-bad' : ''}>{row.missing_punch_out_days}</td>
                  <td>{row.holiday_days} / {row.weekly_off_days}</td>
                  <td>{formatDuration(row.total_working_minutes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="No employees for this month" />}
    </article>
  )
}
