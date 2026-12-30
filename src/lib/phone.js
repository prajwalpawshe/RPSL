// SMS codes need the country code. Numbers typed without one are taken as Indian.
export function toE164(value) {
  const text = String(value || '').replace(/[\s\-().]/g, '')
  if (/^\+[1-9]\d{7,14}$/.test(text)) return text
  const digits = text.replace(/^0/, '')
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`
  return ''
}

// Supabase stores numbers without the leading "+".
export function verifiedPhoneOf(user) {
  return user?.phone && user.phone_confirmed_at ? `+${user.phone.replace(/^\+/, '')}` : ''
}
