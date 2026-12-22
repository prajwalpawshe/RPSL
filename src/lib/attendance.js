// Attendance helpers shared by the employee portal and the HR workspace.
// Times are stored as UTC timestamps and always displayed in the office
// timezone (an IANA name such as Asia/Kolkata), never with fixed offsets.

export const DEFAULT_TIMEZONE = 'Asia/Kolkata'

export const ATTENDANCE_STATUSES = [
  'Present', 'Late', 'Half Day', 'Leave', 'Absent', 'Weekly Off', 'Holiday', 'Logged In', 'Missing Punch Out',
]

// tone -> CSS modifier used by .att-chip--{tone} and .att-day--{tone}
const statusTones = {
  Present: 'present',
  'Logged In': 'logged-in',
  Late: 'late',
  'Half Day': 'half',
  Leave: 'leave',
  Absent: 'absent',
  'Weekly Off': 'off',
  Holiday: 'holiday',
  'Missing Punch Out': 'missing',
}

export function statusTone(status) {
  return statusTones[status] || 'none'
}

// Statuses that mean the employee actually turned up that day.
const attendedStatuses = new Set(['Present', 'Late', 'Half Day', 'Logged In', 'Missing Punch Out'])

function parts(value, timeZone, options) {
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', ...options })
  return Object.fromEntries(formatter.formatToParts(new Date(value)).map((part) => [part.type, part.value]))
}

/** "02:24 PM" in the office timezone, or "—". */
export function formatTime(value, timeZone = DEFAULT_TIMEZONE) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en-IN', { timeZone, hour: '2-digit', minute: '2-digit', hour12: true })
    .format(new Date(value))
    .toUpperCase()
}

/** "3 Nov 2026, 02:24:37 PM" in the office timezone. */
export function formatDateTime(value, timeZone = DEFAULT_TIMEZONE) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
  }).format(new Date(value)).replace(/\b(am|pm)\b/, (meridiem) => meridiem.toUpperCase())
}

/** Formats a plain YYYY-MM-DD date without timezone shifts: "03 Nov, 2026". */
export function formatDay(isoDate, options = { day: '2-digit', month: 'short', year: 'numeric' }) {
  if (!isoDate) return '—'
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options }).format(new Date(Date.UTC(year, month - 1, day)))
}

/** 455 -> "7h 35m"; null -> "—". */
export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) return '—'
  const total = Math.max(0, Math.round(Number(minutes)))
  const hours = Math.floor(total / 60)
  const rest = total % 60
  return hours ? `${hours}h ${String(rest).padStart(2, '0')}m` : `${rest}m`
}

/** Today's date (YYYY-MM-DD) in the office timezone. */
export function todayInZone(timeZone = DEFAULT_TIMEZONE, now = new Date()) {
  const { year, month, day } = parts(now, timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' })
  return `${year}-${month}-${day}`
}

/** "YYYY-MM-01" for the month containing an ISO date. */
export function monthStart(isoDate) {
  return `${isoDate.slice(0, 7)}-01`
}

/** Moves a "YYYY-MM-01" month by n months. */
export function shiftMonth(isoMonth, n) {
  const [year, month] = isoMonth.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1 + n, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`
}

/** Adds n days to a YYYY-MM-DD date. */
export function addDays(isoDate, n) {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + n)).toISOString().slice(0, 10)
}

/**
 * Value for <input type="datetime-local"> showing a timestamp as office wall
 * clock time ("2026-11-03T14:24"). The database converts it back using the
 * same office timezone.
 */
export function toZonedInputValue(value, timeZone = DEFAULT_TIMEZONE) {
  if (!value) return ''
  const p = parts(value, timeZone, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/**
 * Month summary from get_attendance_calendar rows.
 * Working days = days that have a status other than Weekly Off / Holiday
 * (past days, today and future days with approved leave).
 */
export function summarizeMonth(days) {
  const count = (status) => days.filter((day) => day.day_status === status).length
  const workingDays = days.filter((day) => day.day_status && !['Weekly Off', 'Holiday'].includes(day.day_status)).length
  const attendedDays = days.filter((day) => attendedStatuses.has(day.day_status)).length
  return {
    workingDays,
    attendedDays,
    present: count('Present') + count('Logged In'),
    late: count('Late'),
    halfDay: count('Half Day'),
    leave: count('Leave'),
    absent: count('Absent'),
    missingPunchOut: count('Missing Punch Out'),
    workedMinutes: days.reduce((total, day) => total + (day.working_minutes || 0), 0),
    attendanceRate: workingDays ? Math.round((attendedDays / workingDays) * 1000) / 10 : 0,
  }
}

/**
 * Sunday-first calendar grid for a month: an array of weeks, each with 7 cells.
 * Cells outside the month are { date, inMonth: false }.
 */
export function buildCalendarGrid(isoMonth, days = []) {
  const byDate = new Map(days.map((day) => [day.calendar_date, day]))
  const [year, month] = isoMonth.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1, 1))
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const start = addDays(isoMonth, -first.getUTCDay())
  const cellCount = Math.ceil((first.getUTCDay() + daysInMonth) / 7) * 7
  const weeks = []
  for (let index = 0; index < cellCount; index += 1) {
    const date = addDays(start, index)
    const cell = { date, inMonth: date.slice(0, 7) === isoMonth.slice(0, 7), day: byDate.get(date) || null }
    if (index % 7 === 0) weeks.push([])
    weeks.at(-1).push(cell)
  }
  return weeks
}

/** CSV text; every value is quoted, and leading formula characters are neutralised. */
export function toCsv(columns, rows) {
  const escape = (value) => {
    let text = String(value ?? '')
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return `"${text.replaceAll('"', '""')}"`
  }
  return [columns.map((column) => escape(column.label)), ...rows.map((row) => columns.map((column) => escape(column.value(row))))]
    .map((line) => line.join(','))
    .join('\r\n')
}

export function downloadText(text, filename, type = 'text/csv;charset=utf-8') {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\ufeff', text], { type }))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

/** Turns a Supabase/PostgREST error into a readable sentence. */
export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback
  if (typeof error === 'string') return error
  if (error.message === 'Failed to fetch') return 'Network error. Check your connection and try again.'
  return error.message || fallback
}
