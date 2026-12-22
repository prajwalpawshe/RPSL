import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDay } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'

export default function HRHolidays({ today }) {
  const [year, setYear] = useState(Number(today.slice(0, 4)))
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [version, setVersion] = useState(0)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    supabase.from('holidays').select('id,holiday_date,name,is_optional')
      .gte('holiday_date', `${year}-01-01`).lte('holiday_date', `${year}-12-31`).order('holiday_date')
      .then(({ data, error }) => {
        if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load holidays.') : '', rows: data || [] })
      })
    return () => { active = false }
  }, [year, version])

  async function add(event) {
    event.preventDefault()
    setNotice(null)
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const holiday = {
      holiday_date: String(form.get('holiday_date') || ''),
      name: String(form.get('name') || '').trim(),
      is_optional: form.get('is_optional') === 'on',
    }
    if (!holiday.holiday_date || !holiday.name) {
      setNotice({ tone: 'error', text: 'Enter a date and a holiday name.' })
      return
    }
    setBusy(true)
    const { error } = await supabase.from('holidays').insert(holiday)
    setBusy(false)
    if (error) {
      setNotice({ tone: 'error', text: /duplicate|unique/i.test(error.message) ? 'There is already a holiday on that date.' : errorMessage(error) })
      return
    }
    formElement.reset()
    setNotice({ tone: 'success', text: `${holiday.name} added.` })
    setYear(Number(holiday.holiday_date.slice(0, 4)))
    setVersion((value) => value + 1)
  }

  async function remove(holiday) {
    if (!window.confirm(`Remove ${holiday.name} (${formatDay(holiday.holiday_date)})? Days already counted as a holiday will become working days.`)) return
    const { error } = await supabase.from('holidays').delete().eq('id', holiday.id)
    if (error) setNotice({ tone: 'error', text: errorMessage(error) })
    else {
      setNotice({ tone: 'success', text: `${holiday.name} removed.` })
      setVersion((value) => value + 1)
    }
  }

  return (
    <div className="att-grid-2">
      <article className="att-card">
        <div className="att-card__head"><div><h2>Add holiday</h2><p>Holidays are excluded from working days and absences.</p></div></div>
        <form className="att-form" onSubmit={add}>
          <label>Date<input name="holiday_date" type="date" required /></label>
          <label>Name<input name="name" required maxLength={120} placeholder="e.g. Diwali" /></label>
          <label className="att-form__check"><input name="is_optional" type="checkbox" />Optional holiday</label>
          <div className="att-form__actions"><button className="att-btn att-btn--primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Add holiday'}</button></div>
        </form>
        <Message tone={notice?.tone}>{notice?.text}</Message>
      </article>
      <article className="att-card">
        <div className="att-card__head">
          <div><h2>Holiday calendar {year}</h2><p>{state.rows.length} holiday(s)</p></div>
          <div className="hr-actions">
            <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => setYear(year - 1)} aria-label="Previous year">‹</button>
            <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => setYear(year + 1)} aria-label="Next year">›</button>
          </div>
        </div>
        <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>
        {state.loading ? <Loading /> : state.rows.length ? (
          <div className="att-table-wrap">
            <table className="att-table">
              <thead><tr><th>Date</th><th>Holiday</th><th>Type</th><th /></tr></thead>
              <tbody>
                {state.rows.map((holiday) => (
                  <tr key={holiday.id}>
                    <td>{formatDay(holiday.holiday_date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    <td>{holiday.name}</td>
                    <td>{holiday.is_optional ? 'Optional' : 'Company'}</td>
                    <td><button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => remove(holiday)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState title={`No holidays in ${year}`} />}
      </article>
    </div>
  )
}
