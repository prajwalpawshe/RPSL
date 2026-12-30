import { useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { expiryState } from '../../lib/seafarer.js'
import { formatDay } from '../../lib/attendance.js'
import './seafarer.css'

const FIELDS = [['rank', 'Rank'], ['indos_number', 'INDoS'], ['cdc_number', 'CDC'], ['available_from', 'Available from'], ['last_vessel', 'Last vessel'], ['last_vessel_type', 'Vessel type'], ['last_sign_off', 'Signed off'], ['kin_name', 'Next of kin'], ['kin_relation', 'Relationship'], ['kin_phone', 'Kin phone']]
const DATES = ['available_from', 'last_sign_off']

// Staff view of a candidate's seafarer details, loaded when opened. What can be
// read is decided by the database.
export default function SeafarerInfo({ candidateId }) {
  const [data, setData] = useState(null)

  async function load(event) {
    if (!event.currentTarget.open || data || !supabase) return
    const [details, documents, photo] = await Promise.all([
      supabase.from('seafarer_details').select('*').eq('candidate_id', candidateId).maybeSingle(),
      supabase.from('candidate_documents').select('*').eq('candidate_id', candidateId).order('uploaded_at', { ascending: false }),
      supabase.from('candidate_photos').select('storage_path').eq('candidate_id', candidateId).maybeSingle(),
    ])
    const all = documents.data || []
    const selfie = all.find((item) => item.category === 'Live Selfie')
    // The selfie beside the profile photo, so staff can compare the two.
    const faces = await Promise.all([[selfie?.storage_path, selfie && `Live selfie, ${formatDay(selfie.uploaded_at.slice(0, 10))} · ${selfie.verification_status}`], [photo.data?.storage_path, 'Profile photo']]
      .filter(([path]) => path)
      .map(async ([path, label]) => ({ label, url: (await supabase.storage.from('candidate-private').createSignedUrl(path, 300)).data?.signedUrl })))
    setData({ unavailable: Boolean(details.error), details: details.data, faces: faces.filter((face) => face.url), documents: all.filter((item) => item.expiry_date) })
  }

  const filled = data?.details ? FIELDS.filter(([key]) => data.details[key]) : []

  return (
    <details className="sf-info" onToggle={load}>
      <summary>Seafarer details and selfie</summary>
      {!data && <p>Loading…</p>}
      {data?.faces.length > 0 && <div className="sf-faces">{data.faces.map((face) => <figure key={face.label}><a href={face.url} target="_blank" rel="noreferrer"><img src={face.url} alt={face.label} /></a><figcaption>{face.label}</figcaption></figure>)}</div>}
      {data && !filled.length && <p>{data.unavailable ? 'Seafarer details are not available yet.' : 'No seafarer details added yet.'}</p>}
      {filled.length > 0 && <dl>{filled.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{DATES.includes(key) ? formatDay(data.details[key]) : data.details[key]}</dd></div>)}</dl>}
      {data?.documents.length > 0 && <ul>{data.documents.map((item) => <li key={item.id}>{item.category}: expires {formatDay(item.expiry_date)} {expiryState(item.expiry_date).label && <b>({expiryState(item.expiry_date).label})</b>}</li>)}</ul>}
    </details>
  )
}
