import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage, formatDateTime } from '../../lib/attendance.js'
import { EmptyState, Loading, Message } from '../attendance/AttendanceUI.jsx'

// Published office announcements. RLS returns only published, due items.
export default function Announcements({ timeZone }) {
  const [state, setState] = useState({ loading: true, error: '', items: [] })

  useEffect(() => {
    let active = true
    supabase.from('office_announcements')
      .select('id,title,message,publish_at,created_at')
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data, error }) => {
        if (active) setState({ loading: false, error: error ? errorMessage(error, 'Unable to load announcements.') : '', items: data || [] })
      })
    return () => { active = false }
  }, [])

  return (
    <article className="att-card">
      <div className="att-card__head"><div><h2>Announcements</h2><p>From HR</p></div></div>
      <Message tone="error">{state.error}</Message>
      {state.loading ? <Loading /> : state.items.length ? (
        <ul className="emp-announcements">
          {state.items.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <p>{item.message}</p>
              <small>{formatDateTime(item.publish_at || item.created_at, timeZone)}</small>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No announcements" />}
    </article>
  )
}
