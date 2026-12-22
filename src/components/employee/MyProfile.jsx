import { useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDay } from '../../lib/attendance.js'
import { Message } from '../attendance/AttendanceUI.jsx'

export default function MyProfile({ employee, profile, timeZone }) {
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)

  async function changePassword(event) {
    event.preventDefault()
    setMessage(null)
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const password = String(form.get('password') || '')
    if (password.length < 8) {
      setMessage({ tone: 'error', text: 'Use at least 8 characters.' })
      return
    }
    if (password !== String(form.get('confirm') || '')) {
      setMessage({ tone: 'error', text: 'The two passwords do not match.' })
      return
    }
    setBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) setMessage({ tone: 'error', text: errorMessage(error) })
      else {
        formElement.reset()
        setMessage({ tone: 'success', text: 'Your password has been changed.' })
      }
    } catch (error) {
      setMessage({ tone: 'error', text: errorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="att-grid-2">
      <article className="att-card">
        <div className="att-card__head"><div><h2>{employee.full_name}</h2><p>To correct these details, contact HR.</p></div></div>
        <dl className="att-detail-list">
          <div><dt>Employee code</dt><dd>{employee.employee_code}</dd></div>
          <div><dt>Work email</dt><dd>{employee.work_email || profile.email}</dd></div>
          <div><dt>Phone</dt><dd>{employee.phone || '—'}</dd></div>
          <div><dt>Department</dt><dd>{employee.department?.name || '—'}</dd></div>
          <div><dt>Designation</dt><dd>{employee.designation || '—'}</dd></div>
          <div><dt>Joining date</dt><dd>{employee.joining_date ? formatDay(employee.joining_date) : '—'}</dd></div>
          <div><dt>Status</dt><dd>{employee.employment_status}</dd></div>
          <div><dt>Office timezone</dt><dd>{timeZone}</dd></div>
        </dl>
      </article>
      <article className="att-card">
        <div className="att-card__head"><div><h2>Change password</h2><p>You stay signed in on this device.</p></div></div>
        <Message tone={message?.tone}>{message?.text}</Message>
        <form className="att-form" onSubmit={changePassword} noValidate>
          <label>New password<input name="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" /></label>
          <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" /></label>
          <div className="att-form__actions"><button type="submit" className="att-btn att-btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button></div>
        </form>
      </article>
    </div>
  )
}
