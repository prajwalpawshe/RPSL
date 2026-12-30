import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import './seafarer.css'

const BUCKET = 'candidate-private'
const STATUS = { Pending: ['is-pending', 'Waiting for RPSL to check'], Verified: ['is-verified', 'Verified'], Rejected: ['is-rejected', 'Please take it again'] }

// A photo taken from the camera, with no file picker. Hidden until the database
// supports it.
export default function LiveSelfie({ userId, candidateId, onSaved }) {
  const [selfie, setSelfie] = useState(undefined)
  const [stream, setStream] = useState(null)
  const [shot, setShot] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const video = useRef(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('candidate_documents').select('id,live_capture,storage_path,verification_status,verification_remarks,uploaded_at')
      .eq('candidate_id', candidateId).eq('category', 'Live Selfie').order('uploaded_at', { ascending: false }).limit(1)
    if (error) return
    const latest = data?.[0]
    if (!latest) return setSelfie(null)
    const { data: link } = await supabase.storage.from(BUCKET).createSignedUrl(latest.storage_path, 3600)
    setSelfie({ ...latest, url: link?.signedUrl })
  }, [candidateId])

  useEffect(() => {
    Promise.resolve().then(load)
  }, [load])

  // Show the camera once the video element exists, and switch it off afterwards.
  useEffect(() => {
    if (!stream) return undefined
    if (video.current) video.current.srcObject = stream
    return () => stream.getTracks().forEach((track) => track.stop())
  }, [stream])

  const preview = shot?.url
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  if (selfie === undefined) return null

  async function openCamera() {
    setMessage(null)
    setShot(null)
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } }, audio: false }))
    } catch {
      setMessage({ error: true, text: 'The camera could not be opened. Allow camera access for this site, then try again.' })
    }
  }

  function capture() {
    const source = video.current
    if (!source?.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = source.videoWidth
    canvas.height = source.videoHeight
    canvas.getContext('2d').drawImage(source, 0, 0)
    canvas.toBlob((blob) => {
      if (!blob) return
      setShot({ blob, url: URL.createObjectURL(blob) })
      setStream(null)
    }, 'image/jpeg', 0.9)
  }

  async function save() {
    setBusy(true)
    setMessage(null)
    const path = `${userId}/documents/${crypto.randomUUID()}-selfie.jpg`
    let { error } = await supabase.storage.from(BUCKET).upload(path, shot.blob, { contentType: 'image/jpeg', upsert: false })
    if (!error) {
      ({ error } = await supabase.from('candidate_documents').insert({
        candidate_id: candidateId, category: 'Live Selfie', live_capture: true,
        storage_path: path, file_name: 'live-selfie.jpg', mime_type: 'image/jpeg', file_size: shot.blob.size,
      }))
    }
    if (error) setMessage({ error: true, text: `Could not save the selfie: ${error.message}` })
    else {
      setShot(null)
      await load()
      await onSaved?.()
      setMessage({ text: 'Selfie saved.' })
    }
    setBusy(false)
  }

  const status = selfie && STATUS[selfie.verification_status]

  return (
    <section className="cd-panel sf-selfie" aria-label="Live selfie">
      <h2>Live selfie</h2>
      <p className="cd-hint">RPSL staff use this photo to confirm it is really you. Face the camera in good light, without a cap or dark glasses. By saving it you agree to RPSL keeping it with your application.</p>

      {!stream && !shot && selfie?.url && (
        <figure>
          <img src={selfie.url} alt="Your latest selfie" />
          <figcaption>
            <b className={`cd-pill ${status?.[0] || ''}`}>{status?.[1]}</b>
            <small>Taken {new Date(selfie.uploaded_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{selfie.verification_remarks ? ` · ${selfie.verification_remarks}` : ''}</small>
          </figcaption>
        </figure>
      )}
      {stream && <video ref={video} autoPlay muted playsInline aria-label="Camera preview" />}
      {shot && <img className="sf-selfie__shot" src={shot.url} alt="The photo you just took" />}

      {message && <p className={`cd-message${message.error ? ' is-error' : ''}`} role="status">{message.text}</p>}

      <div className="sf-selfie__actions">
        {stream ? <>
          <button type="button" className="cd-button" onClick={capture}>Capture</button>
          <button type="button" className="cd-button is-plain" onClick={() => setStream(null)}>Cancel</button>
        </> : shot ? <>
          <button type="button" className="cd-button" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Use this photo'}</button>
          <button type="button" className="cd-button is-plain" onClick={openCamera} disabled={busy}>Retake</button>
        </> : <button type="button" className="cd-button" onClick={openCamera}>{selfie ? 'Take a new selfie' : 'Open camera'}</button>}
      </div>
    </section>
  )
}
