import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage } from '../../lib/attendance.js'
import { Loading, Message } from '../attendance/AttendanceUI.jsx'

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const suggestedZones = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'UTC']

function validTimeZone(zone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

export default function HRSettings({ settings, departments, reloadContext }) {
  return (
    <div className="hr-settings">
      <OfficeSettingsForm settings={settings} onSaved={reloadContext} />
      <div className="hr-columns">
        <DepartmentsCard departments={departments} onChanged={reloadContext} />
        <LeaveTypesCard />
      </div>
    </div>
  )
}

function OfficeSettingsForm({ settings, onSaved }) {
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  if (!settings) return <Message tone="warn">Office settings were not found. Apply the employee portal migrations.</Message>

  async function submit(event) {
    event.preventDefault()
    setNotice(null)
    const form = new FormData(event.currentTarget)
    const number = (key) => Number(form.get(key))
    const weeklyOffs = days.map((_, index) => index).filter((index) => form.get(`off_${index}`) === 'on')
    const update = {
      office_name: String(form.get('office_name') || '').trim(),
      timezone: String(form.get('timezone') || '').trim(),
      standard_start_time: String(form.get('standard_start_time') || ''),
      standard_end_time: String(form.get('standard_end_time') || ''),
      late_grace_minutes: number('late_grace_minutes'),
      break_minutes: number('break_minutes'),
      half_day_threshold_minutes: number('half_day_threshold_minutes'),
      weekly_offs: weeklyOffs,
      working_days: days.map((_, index) => index).filter((index) => !weeklyOffs.includes(index)),
      overnight_shifts_enabled: form.get('overnight_shifts_enabled') === 'on',
      world_clock_zones: [...new Set(String(form.get('world_clock_zones') || '').split(',').map((zone) => zone.trim()).filter(Boolean))],
    }
    const badZone = update.world_clock_zones.find((zone) => !validTimeZone(zone))
    if (badZone) {
      setNotice({ tone: 'error', text: `World clock: "${badZone}" is not a valid timezone. Use names like Asia/Dubai.` })
      return
    }
    if (update.world_clock_zones.length > 8) {
      setNotice({ tone: 'error', text: 'The world clock shows at most 8 timezones.' })
      return
    }
    if (!update.office_name || !update.standard_start_time || !update.standard_end_time) {
      setNotice({ tone: 'error', text: 'Office name, start time and end time are required.' })
      return
    }
    if (!validTimeZone(update.timezone)) {
      setNotice({ tone: 'error', text: `"${update.timezone}" is not a valid timezone. Use a name like Asia/Kolkata.` })
      return
    }
    if ([update.late_grace_minutes, update.break_minutes, update.half_day_threshold_minutes].some((value) => !Number.isInteger(value) || value < 0)) {
      setNotice({ tone: 'error', text: 'Minutes must be whole numbers of zero or more.' })
      return
    }
    if (!update.overnight_shifts_enabled && update.standard_end_time <= update.standard_start_time) {
      setNotice({ tone: 'error', text: 'End time must be after start time unless overnight shifts are enabled.' })
      return
    }
    setBusy(true)
    const { error } = await supabase.from('office_settings').update(update).eq('id', 1)
    setBusy(false)
    if (error) setNotice({ tone: 'error', text: errorMessage(error) })
    else {
      setNotice({ tone: 'success', text: 'Office settings saved. New rules apply to punches from now on; past records are not recalculated.' })
      onSaved()
    }
  }

  return (
    <article className="att-card">
      <div className="att-card__head"><div><h2>Office settings</h2><p>Used to mark late arrivals, half days, weekly offs and absences.</p></div></div>
      <form className="att-form" onSubmit={submit}>
        <div className="att-form__grid">
          <label>Office name<input name="office_name" defaultValue={settings.office_name} required /></label>
          <label>Timezone (IANA name)
            <input name="timezone" defaultValue={settings.timezone} list="hr-timezones" required />
            <datalist id="hr-timezones">{suggestedZones.map((zone) => <option key={zone} value={zone} />)}</datalist>
          </label>
          <label>Office start time<input name="standard_start_time" type="time" defaultValue={settings.standard_start_time?.slice(0, 5)} required /></label>
          <label>Office end time<input name="standard_end_time" type="time" defaultValue={settings.standard_end_time?.slice(0, 5)} required /></label>
          <label>Late grace period (minutes)<input name="late_grace_minutes" type="number" min="0" step="1" defaultValue={settings.late_grace_minutes} /></label>
          <label>Break deducted from worked time (minutes)<input name="break_minutes" type="number" min="0" step="1" defaultValue={settings.break_minutes} /></label>
          <label>Half day if worked less than (minutes)<input name="half_day_threshold_minutes" type="number" min="0" step="1" defaultValue={settings.half_day_threshold_minutes} /></label>
        </div>
        <fieldset className="hr-weekdays">
          <legend>Weekly off days</legend>
          {days.map((day, index) => (
            <label key={day} className="att-form__check"><input type="checkbox" name={`off_${index}`} defaultChecked={settings.weekly_offs?.includes(index)} />{day}</label>
          ))}
        </fieldset>
        <label>World clock on employee dashboards (up to 8, comma-separated)
          <input name="world_clock_zones" defaultValue={(settings.world_clock_zones || []).join(', ')} placeholder="Asia/Kolkata, Asia/Dubai, Asia/Singapore, Europe/London" />
        </label>
        <label className="att-form__check"><input type="checkbox" name="overnight_shifts_enabled" defaultChecked={settings.overnight_shifts_enabled} />Allow overnight shifts (punch out the day after punching in)</label>
        <Message tone={notice?.tone}>{notice?.text}</Message>
        <div className="att-form__actions"><button className="att-btn att-btn--primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></div>
      </form>
    </article>
  )
}

function DepartmentsCard({ departments, onChanged }) {
  const [notice, setNotice] = useState(null)

  async function add(event) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const name = String(form.get('name') || '').trim()
    const code = String(form.get('code') || '').trim().toUpperCase() || null
    if (!name) return
    const { error } = await supabase.from('departments').insert({ name, code })
    if (error) setNotice({ tone: 'error', text: /duplicate|unique/i.test(error.message) ? 'That department name or code already exists.' : errorMessage(error) })
    else {
      formElement.reset()
      setNotice({ tone: 'success', text: `${name} added.` })
      onChanged()
    }
  }

  async function toggle(department) {
    const { error } = await supabase.from('departments').update({ is_active: !department.is_active }).eq('id', department.id)
    if (error) setNotice({ tone: 'error', text: errorMessage(error) })
    else onChanged()
  }

  return (
    <article className="att-card">
      <div className="att-card__head"><div><h2>Departments</h2><p>Inactive departments stay on existing employees.</p></div></div>
      <form className="hr-inline-form" onSubmit={add}>
        <input className="att-input" name="name" placeholder="Department name" required aria-label="Department name" />
        <input className="att-input" name="code" placeholder="Code" aria-label="Department code" />
        <button className="att-btn att-btn--primary" type="submit">Add</button>
      </form>
      <Message tone={notice?.tone}>{notice?.text}</Message>
      <ul className="emp-list">
        {departments.map((department) => (
          <li key={department.id}>
            <div><strong>{department.name}</strong><small>{department.code || 'No code'} · {department.is_active ? 'Active' : 'Inactive'}</small></div>
            <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => toggle(department)}>{department.is_active ? 'Deactivate' : 'Activate'}</button>
          </li>
        ))}
        {!departments.length && <li><small>No departments yet.</small></li>}
      </ul>
    </article>
  )
}

function LeaveTypesCard() {
  const [state, setState] = useState({ loading: true, rows: [], error: '' })
  const [version, setVersion] = useState(0)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let active = true
    supabase.from('leave_types').select('id,name,code,is_paid,is_active').order('name').then(({ data, error }) => {
      if (active) setState({ loading: false, rows: data || [], error: error ? errorMessage(error) : '' })
    })
    return () => { active = false }
  }, [version])

  async function add(event) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const name = String(form.get('name') || '').trim()
    if (!name) return
    const { error } = await supabase.from('leave_types').insert({
      name, code: String(form.get('code') || '').trim().toUpperCase() || null, is_paid: form.get('is_paid') === 'on',
    })
    if (error) setNotice({ tone: 'error', text: /duplicate|unique/i.test(error.message) ? 'That leave type already exists.' : errorMessage(error) })
    else {
      formElement.reset()
      setNotice({ tone: 'success', text: `${name} added.` })
      setVersion((value) => value + 1)
    }
  }

  async function toggle(type) {
    const { error } = await supabase.from('leave_types').update({ is_active: !type.is_active }).eq('id', type.id)
    if (error) setNotice({ tone: 'error', text: errorMessage(error) })
    else setVersion((value) => value + 1)
  }

  return (
    <article className="att-card">
      <div className="att-card__head"><div><h2>Leave types</h2><p>Leave balances are not tracked until an accrual policy is confirmed.</p></div></div>
      <form className="hr-inline-form" onSubmit={add}>
        <input className="att-input" name="name" placeholder="Leave type" required aria-label="Leave type name" />
        <input className="att-input" name="code" placeholder="Code" aria-label="Leave type code" />
        <label className="att-form__check"><input type="checkbox" name="is_paid" defaultChecked />Paid</label>
        <button className="att-btn att-btn--primary" type="submit">Add</button>
      </form>
      <Message tone={notice?.tone}>{notice?.text}</Message>
      <Message tone="error">{state.error}</Message>
      {state.loading ? <Loading /> : (
        <ul className="emp-list">
          {state.rows.map((type) => (
            <li key={type.id}>
              <div><strong>{type.name}</strong><small>{type.code || 'No code'} · {type.is_paid ? 'Paid' : 'Unpaid'} · {type.is_active ? 'Active' : 'Inactive'}</small></div>
              <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => toggle(type)}>{type.is_active ? 'Deactivate' : 'Activate'}</button>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
