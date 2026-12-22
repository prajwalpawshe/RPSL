import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import {
  ATTENDANCE_STATUSES, addDays, downloadText, errorMessage, formatDateTime, formatDay, formatDuration, formatTime, toCsv, toZonedInputValue,
} from '../../lib/attendance.js'
import { EmptyState, Loading, Message, StatusChip } from '../attendance/AttendanceUI.jsx'

// Statuses HR may set. "Logged In" is derived, never stored.
const correctableStatuses = ATTENDANCE_STATUSES.filter((status) => status !== 'Logged In')

export default function HRAttendance({ today, timeZone, departments, currentEmployeeId }) {
  const [date, setDate] = useState(today)
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [version, setVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [department, setDepartment] = useState('')
  const [correcting, setCorrecting] = useState(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      await supabase.rpc('flag_missing_punch_outs')
      const { data, error } = await supabase.rpc('get_attendance_day', { p_date: date })
      if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load attendance.') : '', rows: data || [] })
    }
    setState((current) => ({ ...current, loading: true }))
    load().catch((error) => { if (active) setState({ loading: false, error: errorMessage(error), rows: [] }) })
    return () => { active = false }
  }, [date, version])

  const departmentName = departments.find((item) => item.id === department)?.name
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return state.rows.filter((row) => (!statusFilter || (statusFilter === 'Not marked' ? !row.day_status : row.day_status === statusFilter))
      && (!department || row.department_name === departmentName)
      && (!term || `${row.full_name} ${row.employee_code}`.toLowerCase().includes(term)))
  }, [state.rows, search, statusFilter, department, departmentName])

  function exportCsv() {
    downloadText(toCsv([
      { label: 'Date', value: () => date },
      { label: 'Employee code', value: (row) => row.employee_code },
      { label: 'Name', value: (row) => row.full_name },
      { label: 'Department', value: (row) => row.department_name },
      { label: 'Status', value: (row) => row.day_status || 'Not marked' },
      { label: `Punch in (${timeZone})`, value: (row) => (row.in_time ? formatTime(row.in_time, timeZone) : '') },
      { label: `Punch out (${timeZone})`, value: (row) => (row.out_time ? formatTime(row.out_time, timeZone) : '') },
      { label: 'Working minutes', value: (row) => row.working_minutes ?? '' },
      { label: 'Note', value: (row) => row.note },
    ], rows), `rpsl-attendance-${date}.csv`)
  }

  return (
    <article className="att-card">
      <div className="att-card__head">
        <div><h2>Daily attendance</h2><p>{formatDay(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · times in {timeZone}</p></div>
        <div className="hr-actions">
          <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button>
          <input className="att-input" type="date" value={date} max={today} onChange={(event) => event.target.value && setDate(event.target.value)} aria-label="Attendance date" />
          <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label="Next day">›</button>
          <button type="button" className="att-btn att-btn--secondary" onClick={exportCsv} disabled={!rows.length}>Export CSV</button>
        </div>
      </div>
      <Message tone="success">{notice}</Message>
      <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>
      <div className="att-toolbar">
        <input className="att-input" type="search" placeholder="Search employee" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search employee" />
        <select className="att-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {[...ATTENDANCE_STATUSES, 'Not marked'].map((status) => <option key={status}>{status}</option>)}
        </select>
        <select className="att-input" value={department} onChange={(event) => setDepartment(event.target.value)} aria-label="Filter by department">
          <option value="">All departments</option>
          {departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>

      {state.loading ? <Loading>Loading attendance…</Loading> : rows.length ? (
        <div className="att-table-wrap">
          <table className="att-table">
            <thead><tr><th>Employee</th><th>Status</th><th>Punch in</th><th>Punch out</th><th>Worked</th><th>Note</th><th /></tr></thead>
            <tbody>
              {rows.map((row) => {
                const own = row.employee_id === currentEmployeeId
                return (
                  <tr key={row.employee_id}>
                    <td><strong>{row.full_name}</strong><small>{row.employee_code}{row.department_name ? ` · ${row.department_name}` : ''}</small></td>
                    <td><StatusChip status={row.day_status} /></td>
                    <td>{formatTime(row.in_time, timeZone)}</td>
                    <td>{formatTime(row.out_time, timeZone)}</td>
                    <td>{formatDuration(row.working_minutes)}</td>
                    <td className="hr-note">{row.note || '—'}</td>
                    <td>
                      <button type="button" className="att-btn att-btn--secondary att-btn--small" disabled={own} title={own ? 'Another HR user must correct your own attendance' : undefined} onClick={() => { setNotice(''); setCorrecting(row) }}>Correct</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title={state.rows.length ? 'No rows match these filters' : 'No employees'}>{state.rows.length ? '' : 'Add employees first.'}</EmptyState>}

      {correcting && (
        <CorrectionModal
          row={correcting}
          date={date}
          timeZone={timeZone}
          onClose={() => setCorrecting(null)}
          onSaved={() => {
            setNotice(`Attendance for ${correcting.full_name} was corrected. The original values are kept in the audit log.`)
            setCorrecting(null)
            setVersion((value) => value + 1)
          }}
        />
      )}
    </article>
  )
}

function CorrectionModal({ row, date, timeZone, onClose, onSaved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState({ loading: true, rows: [] })
  const defaultStatus = correctableStatuses.includes(row.day_status) ? row.day_status : 'Present'

  useEffect(() => {
    let active = true
    supabase
      .from('attendance_adjustments')
      .select('id,original_status,corrected_status,original_punch_in,original_punch_out,corrected_punch_in,corrected_punch_out,reason,created_at,record:attendance_records!inner(attendance_date)')
      .eq('employee_id', row.employee_id)
      .eq('record.attendance_date', date)
      .order('created_at', { ascending: false })
      .then(({ data }) => { if (active) setHistory({ loading: false, rows: data || [] }) })
    return () => { active = false }
  }, [row.employee_id, date])

  async function submit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const status = String(form.get('status'))
    const punchIn = String(form.get('punch_in') || '')
    const punchOut = String(form.get('punch_out') || '')
    const reason = String(form.get('reason') || '').trim()
    if (!reason) {
      setError('A reason is required for every correction.')
      return
    }
    if (punchOut && !punchIn) {
      setError('Enter a punch-in time when you enter a punch-out time.')
      return
    }
    if (punchIn && punchOut && punchOut < punchIn) {
      setError('Punch-out cannot be before punch-in.')
      return
    }
    setBusy(true)
    try {
      const { error: rpcError } = await supabase.rpc('correct_attendance', {
        p_employee_id: row.employee_id,
        p_attendance_date: date,
        p_punch_in_local: punchIn || null,
        p_punch_out_local: punchOut || null,
        p_status: status,
        p_reason: reason,
      })
      if (rpcError) setError(errorMessage(rpcError))
      else onSaved()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="att-modal" role="dialog" aria-modal="true" aria-labelledby="correct-title">
      <form className="att-modal__panel att-form" onSubmit={submit} noValidate>
        <h2 id="correct-title">Correct attendance</h2>
        <p>{row.full_name} · {formatDay(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}. Times are office time ({timeZone}).</p>
        <dl className="att-detail-list">
          <div><dt>Current status</dt><dd><StatusChip status={row.day_status} /></dd></div>
          <div><dt>Current punch in / out</dt><dd>{formatTime(row.in_time, timeZone)} – {formatTime(row.out_time, timeZone)}</dd></div>
        </dl>
        <label>Corrected status
          <select name="status" defaultValue={defaultStatus}>
            {correctableStatuses.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <div className="att-form__grid">
          <label>Punch in<input name="punch_in" type="datetime-local" defaultValue={toZonedInputValue(row.in_time, timeZone)} /></label>
          <label>Punch out<input name="punch_out" type="datetime-local" defaultValue={toZonedInputValue(row.out_time, timeZone)} /></label>
        </div>
        <label>Reason for correction *<textarea name="reason" required maxLength={500} placeholder="e.g. Forgot to punch out; confirmed by manager" /></label>
        <Message tone="error">{error}</Message>
        <div className="att-form__actions">
          <button type="button" className="att-btn att-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="att-btn att-btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Save correction'}</button>
        </div>
        <div className="hr-history">
          <h3>Correction history for this day</h3>
          {history.loading ? <Loading /> : history.rows.length ? (
            <ul>
              {history.rows.map((item) => (
                <li key={item.id}>
                  <strong>{item.original_status || 'No record'} → {item.corrected_status}</strong>
                  <small>{formatDateTime(item.created_at, timeZone)} · {item.reason}</small>
                </li>
              ))}
            </ul>
          ) : <p>No previous corrections.</p>}
        </div>
      </form>
    </div>
  )
}
