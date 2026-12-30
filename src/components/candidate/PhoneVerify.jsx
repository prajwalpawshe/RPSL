import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { toE164, verifiedPhoneOf } from '../../lib/phone.js'

const RESEND_SECONDS = 60

// Sends an SMS code to the number and confirms it on the signed-in account.
export default function PhoneVerify({ initialPhone, onVerified, onCancel, cancelLabel }) {
  const [phone, setPhone] = useState(initialPhone || '')
  const [sentTo, setSentTo] = useState('')
  const [code, setCode] = useState('')
  const [wait, setWait] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!wait) return undefined
    const timer = window.setTimeout(() => setWait(wait - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  async function attempt(task) {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (taskError) {
      setError(taskError.message || 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function sendCode(event) {
    event.preventDefault()
    const number = toE164(phone)
    if (!number) {
      setError('Enter a valid mobile number, with the country code if it is not Indian.')
      return
    }
    attempt(async () => {
      const { data, error: sendError } = await supabase.auth.updateUser({ phone: number })
      if (sendError) throw sendError
      // Nothing to type if Supabase already counts this number as confirmed.
      if (verifiedPhoneOf(data?.user) === number) {
        await onVerified(number)
        return
      }
      setSentTo(number)
      setCode('')
      setWait(RESEND_SECONDS)
    })
  }

  function resend() {
    attempt(async () => {
      const { error: resendError } = await supabase.auth.resend({ type: 'phone_change', phone: sentTo })
      if (resendError) throw resendError
      setWait(RESEND_SECONDS)
    })
  }

  function confirm(event) {
    event.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from the SMS.')
      return
    }
    attempt(async () => {
      const { error: verifyError } = await supabase.auth.verifyOtp({ phone: sentTo, token: code, type: 'phone_change' })
      if (verifyError) throw verifyError
      await onVerified(sentTo)
    })
  }

  return (
    <section className="cd-panel cd-verify">
      <span className="cd-verify__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M10.5 18.5h3" /><path d="m9.3 10.6 1.9 1.9 3.6-3.8" /></svg>
      </span>
      <h2>{sentTo ? 'Enter your code' : 'Verify your mobile number'}</h2>
      <p className="cd-verify__lead">{sentTo ? <>We sent a 6-digit code by SMS to <strong>{sentTo}</strong></> : 'We will send a 6-digit code to this number by SMS.'}</p>
      {error && <p className="cd-message is-error" role="alert">{error}</p>}
      {!sentTo ? (
        <form onSubmit={sendCode} noValidate>
          <label>Mobile number<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" placeholder="+91 98765 43210" /></label>
          <button type="submit" className="cd-button" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
        </form>
      ) : (
        <form onSubmit={confirm} noValidate>
          <label>SMS code<input className="cd-verify__code" placeholder="••••••" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} /></label>
          <button type="submit" className="cd-button" disabled={busy}>{busy ? 'Please wait…' : 'Verify number'}</button>
          <div className="cd-verify__links">
            <button type="button" onClick={resend} disabled={busy || wait > 0}>{wait ? `Resend code in ${wait}s` : 'Resend code'}</button>
            <button type="button" onClick={() => { setSentTo(''); setError('') }} disabled={busy}>Change number</button>
          </div>
        </form>
      )}
      <button type="button" className="cd-verify__cancel" onClick={onCancel}>{cancelLabel}</button>
    </section>
  )
}
