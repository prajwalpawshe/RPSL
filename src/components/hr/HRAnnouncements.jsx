import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDateTime } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'

const statusTone = { Draft: 'none', Published: 'present', Archived: 'late' }

// Office announcements. Publishing notifies every active employee once.
export default function HRAnnouncements({ timeZone }) {
  const [state, setState] = useState({ loading: true, error: '', rows: [] })
  const [version, setVersion] = useState(0)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    supabase.from('office_announcements')
      .select('id,title,message,status,publish_at,created_at,updated_at')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load announcements.') : '', rows: data || [] })
      })
    return () => { active = false }
  }, [version])

  async function create(event) {
    event.preventDefault()
    setNotice(null)
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const publish = event.nativeEvent.submitter?.value === 'publish'
    const title = String(form.get('title') || '').trim()
    const message = String(form.get('message') || '').trim()
    if (!title || !message) {
      setNotice({ tone: 'error', text: 'Enter a title and a message.' })
      return
    }
    if (publish && !window.confirm('Publish now? Every active employee gets a notification.')) return
    setBusy(true)
    const { data: userData } = await supabase.auth.getUser()
    const { error } = await supabase.from('office_announcements').insert({
      title,
      message,
      status: publish ? 'Published' : 'Draft',
      publish_at: publish ? new Date().toISOString() : null,
      author_id: userData?.user?.id || null,
    })
    setBusy(false)
    if (error) {
      setNotice({ tone: 'error', text: errorMessage(error) })
      return
    }
    formElement.reset()
    setNotice({ tone: 'success', text: publish ? 'Announcement published and employees notified.' : 'Draft saved.' })
    setVersion((value) => value + 1)
  }

  async function setStatus(row, status) {
    if (status === 'Published' && !window.confirm(`Publish "${row.title}"? Every active employee gets a notification.`)) return
    const update = status === 'Published' ? { status, publish_at: new Date().toISOString() } : { status }
    const { error } = await supabase.from('office_announcements').update(update).eq('id', row.id)
    if (error) setNotice({ tone: 'error', text: errorMessage(error) })
    else {
      setNotice({ tone: 'success', text: status === 'Published' ? 'Published.' : status === 'Archived' ? 'Archived; employees no longer see it.' : 'Moved back to draft.' })
      setVersion((value) => value + 1)
    }
  }

  async function remove(row) {
    if (!window.confirm(`Delete the draft "${row.title}"?`)) return
    const { error } = await supabase.from('office_announcements').delete().eq('id', row.id)
    if (error) setNotice({ tone: 'error', text: errorMessage(error) })
    else setVersion((value) => value + 1)
  }

  return (
    <div className="att-grid-2">
      <article className="att-card">
        <div className="att-card__head"><div><h2>New announcement</h2><p>Shown on every employee dashboard.</p></div></div>
        <form className="att-form" onSubmit={create}>
          <label>Title<input name="title" maxLength={120} required /></label>
          <label>Message<textarea name="message" maxLength={2000} rows={6} required /></label>
          <div className="att-form__actions">
            <button className="att-btn att-btn--secondary" type="submit" value="draft" disabled={busy}>Save draft</button>
            <button className="att-btn att-btn--primary" type="submit" value="publish" disabled={busy}>{busy ? 'Saving…' : 'Publish now'}</button>
          </div>
        </form>
        <Message tone={notice?.tone}>{notice?.text}</Message>
      </article>

      <article className="att-card">
        <div className="att-card__head"><div><h2>All announcements</h2><p>{state.rows.length} total</p></div></div>
        <Message tone="error" onRetry={() => setVersion((value) => value + 1)}>{state.error}</Message>
        {state.loading ? <Loading /> : state.rows.length ? (
          <ul className="emp-list">
            {state.rows.map((row) => (
              <li key={row.id}>
                <div>
                  <strong>{row.title}</strong>
                  <small>{row.message.length > 140 ? `${row.message.slice(0, 140)}…` : row.message}</small>
                  <small>{row.status === 'Published' ? `Published ${formatDateTime(row.publish_at || row.updated_at, timeZone)}` : `Created ${formatDateTime(row.created_at, timeZone)}`}</small>
                </div>
                <div className="hr-actions">
                  <span className={`att-chip att-chip--${statusTone[row.status]}`}>{row.status}</span>
                  {row.status !== 'Published' && <button type="button" className="att-btn att-btn--primary att-btn--small" onClick={() => setStatus(row, 'Published')}>Publish</button>}
                  {row.status === 'Published' && <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => setStatus(row, 'Archived')}>Archive</button>}
                  {row.status === 'Draft' && <button type="button" className="att-btn att-btn--secondary att-btn--small" onClick={() => remove(row)}>Delete</button>}
                </div>
              </li>
            ))}
          </ul>
        ) : <EmptyState title="No announcements yet" />}
      </article>
    </div>
  )
}
