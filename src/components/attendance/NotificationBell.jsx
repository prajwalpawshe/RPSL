import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDateTime } from '../../lib/attendance.js'

const refreshEvery = 60000

// In-app notifications for the signed-in user (leave, corrections,
// announcements). Rows are created by database triggers.
export default function NotificationBell({ timeZone }) {
  const [state, setState] = useState({ items: [], error: '' })
  const [open, setOpen] = useState(false)
  const panel = useRef(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('employee_notifications')
      .select('id,title,message,link,read_at,created_at')
      .order('created_at', { ascending: false })
      .limit(20)
    return { items: data || [], error: error ? errorMessage(error, 'Unable to load notifications.') : '' }
  }, [])

  useEffect(() => {
    let active = true
    const refresh = () => load().then((next) => { if (active) setState(next) }).catch(() => {})
    refresh()
    const timer = window.setInterval(refresh, refreshEvery)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [load])

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => { if (!panel.current?.contains(event.target)) setOpen(false) }
    const escape = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const unread = state.items.filter((item) => !item.read_at)

  async function markRead(ids) {
    const { error } = await supabase.rpc('mark_employee_notifications_read', { p_ids: ids })
    if (!error) setState(await load())
  }

  function openItem(item) {
    if (!item.read_at) markRead([item.id])
    setOpen(false)
    if (item.link) window.location.assign(item.link)
  }

  return (
    <div className="att-bell" ref={panel}>
      <button type="button" className="att-bell__button" aria-expanded={open} aria-label={`Notifications${unread.length ? `, ${unread.length} unread` : ''}`} onClick={() => setOpen((value) => !value)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {unread.length > 0 && <span className="att-bell__count">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
      {open && (
        <div className="att-bell__panel" role="dialog" aria-label="Notifications">
          <div className="att-bell__head">
            <strong>Notifications</strong>
            {unread.length > 0 && <button type="button" onClick={() => markRead(null)}>Mark all read</button>}
          </div>
          {state.error && <p className="att-bell__empty">{state.error}</p>}
          {!state.error && !state.items.length && <p className="att-bell__empty">No notifications yet.</p>}
          <ul>
            {state.items.map((item) => (
              <li key={item.id}>
                <button type="button" className={item.read_at ? '' : 'is-unread'} onClick={() => openItem(item)}>
                  <strong>{item.title}</strong>
                  <span>{item.message}</span>
                  <small>{formatDateTime(item.created_at, timeZone)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
