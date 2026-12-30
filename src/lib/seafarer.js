import { supabase } from './supabase.js'

export const RANKS = ['Master', 'Chief Officer', 'Second Officer', 'Third Officer', 'Deck Cadet', 'Bosun', 'Able Seaman', 'Ordinary Seaman', 'GP Rating', 'Chief Engineer', 'Second Engineer', 'Third Engineer', 'Fourth Engineer', 'Engine Cadet', 'Electro-Technical Officer', 'Fitter', 'Motorman', 'Oiler', 'Wiper', 'Cook', 'Steward']
export const VESSEL_TYPES = ['Bulk Carrier', 'Container', 'Oil Tanker', 'Chemical Tanker', 'Gas Carrier', 'General Cargo', 'Offshore', 'Tug / Barge', 'Passenger']
export const SEAFARER_DOCUMENTS = ['CDC', 'INDoS', 'Certificate of Competency', 'STCW Certificate', 'Medical Certificate']

const STEPS = ['Applied', 'Under review', 'Documents checked', 'Shortlisted', 'Interview', 'Selected']
const STEP_OF = { 'New Application': 0, 'Under Review': 1, 'Documents Pending': 1, 'Documents Verified': 2, Shortlisted: 3, 'Interview Scheduled': 4, Selected: 5 }

// Null for statuses that are not a stage on the way, such as Rejected.
export function progressOf(status) {
  const current = STEP_OF[status]
  return current === undefined ? null : { steps: STEPS, current }
}

const DAY = 24 * 60 * 60 * 1000

// Warns from 90 days before a document's expiry date.
export function expiryState(date, now = new Date()) {
  if (!date) return null
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - today) / DAY)
  if (days < 0) return { tone: 'is-rejected', label: 'Expired' }
  if (days <= 90) return { tone: 'is-pending', label: days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}` }
  return { tone: '', label: '' }
}

export function filterVacancies(vacancies, { text = '', rank = '', vessel = '' }) {
  const term = text.trim().toLowerCase()
  return vacancies.filter((vacancy) => (!rank || vacancy.rank === rank)
    && (!vessel || vacancy.vessel_type === vessel)
    && (!term || `${vacancy.job_title} ${vacancy.department} ${vacancy.location || ''} ${vacancy.rank || ''}`.toLowerCase().includes(term)))
}

// False until the seafarer migration has been run on the database.
export async function seafarerEnabled() {
  if (!supabase) return false
  const { error } = await supabase.from('vacancies').select('rank').limit(1)
  return !error
}

const SEAFARER_COLUMNS = 'rank,vessel_type,joining_date'

// Runs a vacancy query with the new columns, or without them on an older database.
export async function selectVacancies(build, columns) {
  const full = await build(`${columns},${SEAFARER_COLUMNS}`)
  return full.error ? build(columns) : full
}
