import { describe, expect, it } from 'vitest'
import {
  addDays, buildCalendarGrid, formatDuration, formatTime, shiftMonth, statusTone,
  summarizeMonth, toCsv, todayInZone, toZonedInputValue,
} from './attendance.js'

describe('timezone display', () => {
  it('shows UTC timestamps in office time (Asia/Kolkata, +05:30)', () => {
    expect(formatTime('2026-11-03T08:54:37Z', 'Asia/Kolkata')).toBe('02:24 PM')
    expect(toZonedInputValue('2026-11-03T08:54:37Z', 'Asia/Kolkata')).toBe('2026-11-03T14:24')
  })

  it('uses the office date, not the device date, near midnight', () => {
    // 20:00 UTC on 3 Nov is already 4 Nov in Kolkata.
    expect(todayInZone('Asia/Kolkata', new Date('2026-11-03T20:00:00Z'))).toBe('2026-11-04')
    expect(todayInZone('Europe/London', new Date('2026-11-03T20:00:00Z'))).toBe('2026-11-03')
  })

  it('follows daylight-saving changes without fixed offsets', () => {
    // London is UTC+0 in winter and UTC+1 after 29 March 2026.
    expect(toZonedInputValue('2026-03-28T12:00:00Z', 'Europe/London')).toBe('2026-03-28T12:00')
    expect(toZonedInputValue('2026-03-30T12:00:00Z', 'Europe/London')).toBe('2026-03-30T13:00')
  })
})

describe('durations and dates', () => {
  it('formats working minutes', () => {
    expect(formatDuration(null)).toBe('—')
    expect(formatDuration(45)).toBe('45m')
    expect(formatDuration(455)).toBe('7h 35m')
  })

  it('moves across month and year boundaries', () => {
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01')
    expect(shiftMonth('2026-01-01', -1)).toBe('2025-12-01')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
  })
})

describe('calendar', () => {
  it('builds a Sunday-first grid (November 2026 starts on a Sunday)', () => {
    const weeks = buildCalendarGrid('2026-11-01', [{ calendar_date: '2026-11-03', day_status: 'Present' }])
    expect(weeks).toHaveLength(5)
    expect(weeks[0][0]).toMatchObject({ date: '2026-11-01', inMonth: true })
    expect(weeks[0][2].day.day_status).toBe('Present')
    expect(weeks.flat().filter((cell) => cell.inMonth)).toHaveLength(30)
  })

  it('pads days outside the month (December 2026 starts on a Tuesday)', () => {
    const weeks = buildCalendarGrid('2026-12-01')
    expect(weeks[0][0]).toMatchObject({ date: '2026-11-29', inMonth: false })
    expect(weeks[0][2]).toMatchObject({ date: '2026-12-01', inMonth: true })
  })

  it('maps every status to a style', () => {
    expect(statusTone('Missing Punch Out')).toBe('missing')
    expect(statusTone(null)).toBe('none')
  })
})

describe('monthly summary', () => {
  it('counts statuses and excludes weekly offs and holidays from working days', () => {
    const summary = summarizeMonth([
      { day_status: 'Weekly Off' },
      { day_status: 'Holiday' },
      { day_status: 'Present', working_minutes: 480 },
      { day_status: 'Late', working_minutes: 420 },
      { day_status: 'Half Day', working_minutes: 200 },
      { day_status: 'Leave' },
      { day_status: 'Absent' },
      { day_status: 'Missing Punch Out' },
      { day_status: 'Logged In' },
      { day_status: null },
    ])
    expect(summary).toMatchObject({
      workingDays: 7, attendedDays: 5, present: 2, late: 1, halfDay: 1, leave: 1, absent: 1, missingPunchOut: 1, workedMinutes: 1100,
    })
    expect(summary.attendanceRate).toBe(71.4)
  })

  it('handles an empty month', () => {
    expect(summarizeMonth([]).attendanceRate).toBe(0)
  })
})

describe('CSV export', () => {
  it('quotes values and neutralises spreadsheet formulas', () => {
    const csv = toCsv([{ label: 'Name', value: (row) => row.name }], [{ name: '=HYPERLINK("x")' }, { name: 'A "B"' }])
    expect(csv).toBe('"Name"\r\n"\'=HYPERLINK(""x"")"\r\n"A ""B"""')
  })
})
