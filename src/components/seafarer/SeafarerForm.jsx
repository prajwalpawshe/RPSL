import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { RANKS, VESSEL_TYPES } from '../../lib/seafarer.js'

const EMPTY = { rank: '', indos_number: '', cdc_number: '', last_vessel: '', last_vessel_type: '', last_sign_off: '', available_from: '', kin_name: '', kin_relation: '', kin_phone: '' }

// The candidate's own seafaring details. Hidden until the database supports it.
export default function SeafarerForm({ candidateId }) {
  const [form, setForm] = useState(null)
  const [exists, setExists] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    let active = true
    supabase.from('seafarer_details').select('*').eq('candidate_id', candidateId).maybeSingle().then(({ data, error }) => {
      if (!active || error) return
      setExists(Boolean(data))
      setForm(Object.fromEntries(Object.keys(EMPTY).map((key) => [key, data?.[key] || ''])))
    })
    return () => { active = false }
  }, [candidateId])

  if (!form) return null
  const field = (name) => ({ name, value: form[name], onChange: (event) => setForm((current) => ({ ...current, [name]: event.target.value })) })

  async function save(event) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    const values = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim() || null]))
    values.updated_at = new Date().toISOString()
    const { error } = exists
      ? await supabase.from('seafarer_details').update(values).eq('candidate_id', candidateId)
      : await supabase.from('seafarer_details').insert({ ...values, candidate_id: candidateId })
    setBusy(false)
    if (error) setMessage({ error: true, text: `Could not save: ${error.message}` })
    else {
      setExists(true)
      setMessage({ text: 'Seafarer details saved.' })
    }
  }

  return (
    <section className="cd-panel" aria-label="Seafarer details">
      <h2>Seafarer details</h2>
      <p className="cd-hint">Fill in what applies to you. New entrants can leave the sea service fields empty.</p>
      <form onSubmit={save}>
        <div className="cd-grid">
          <label>Rank<select {...field('rank')}><option value="">Select</option>{RANKS.map((rank) => <option key={rank}>{rank}</option>)}</select></label>
          <label>INDoS number<input {...field('indos_number')} autoComplete="off" /></label>
          <label>CDC number<input {...field('cdc_number')} autoComplete="off" /></label>
          <label>Available to join from<input type="date" {...field('available_from')} /></label>
          <label>Last vessel<input {...field('last_vessel')} /></label>
          <label>Last vessel type<select {...field('last_vessel_type')}><option value="">Select</option>{VESSEL_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
          <label>Last sign-off date<input type="date" {...field('last_sign_off')} /></label>
        </div>
        <h3 className="sf-subhead">Next of kin</h3>
        <div className="cd-grid">
          <label>Name<input {...field('kin_name')} /></label>
          <label>Relationship<input {...field('kin_relation')} /></label>
          <label>Phone<input type="tel" {...field('kin_phone')} /></label>
        </div>
        {message && <p className={`cd-message${message.error ? ' is-error' : ''}`} role="status">{message.text}</p>}
        <button type="submit" className="cd-button" disabled={busy}>{busy ? 'Saving…' : 'Save seafarer details'}</button>
      </form>
    </section>
  )
}
