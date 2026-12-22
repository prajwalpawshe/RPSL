import { useState } from 'react'
import { formatDay, formatDuration, formatTime, shiftMonth, summarizeMonth } from '../../lib/attendance.js'
import { AttendanceCalendar, EmptyState, Loading, Message, StatCard, StatusChip } from '../attendance/AttendanceUI.jsx'
import PunchCard from './PunchCard.jsx'
import { useCalendar } from './useEmployeeData.js'

export function AttendanceTabs({ active }) {
  return (
    <nav className="att-tabs" aria-label="Attendance sections">
      <a href="#/employee/attendance" className={active === 'attendance' ? 'is-active' : ''} aria-current={active === 'attendance' ? 'page' : undefined}>Attendance</a>
      <a href="#/employee/leave" className={active === 'leave' ? 'is-active' : ''} aria-current={active === 'leave' ? 'page' : undefined}>Leave</a>
      <a href="#/employee/corrections" className={active === 'corrections' ? 'is-active' : ''} aria-current={active === 'corrections' ? 'page' : undefined}>Corrections</a>
    </nav>
  )
}

export default function MyAttendance({ timeZone, today, currentMonth, current, todayRow, version, refresh }) {
  const [month, setMonth] = useState(currentMonth)
  const [selectedDate, setSelectedDate] = useState(today)
  const other = useCalendar(month === currentMonth ? null : month, version)
  const view = month === currentMonth ? current : other
  const pastDays = view.days.filter((day) => day.calendar_date <= today)
  const summary = summarizeMonth(pastDays)
  const history = [...pastDays].filter((day) => day.day_status).reverse()
  const selected = view.days.find((day) => day.calendar_date === selectedDate)
  const monthName = formatDay(month, { month: 'long' })

  return (
    <>
      <AttendanceTabs active="attendance" />
      <Message tone="error" onRetry={refresh}>{view.error}</Message>

      <div className="att-stats emp-attendance__stats">
        <StatCard label="Attendance rate" value={`${summary.attendanceRate}%`} detail={`${summary.attendedDays} days present out of ${summary.workingDays} working days`} />
        <StatCard label="Late arrivals" value={summary.late} tone={summary.late ? 'warn' : ''} detail={`${summary.late} days with late check-in`} />
        <StatCard label="Absences" value={summary.absent} tone={summary.absent ? 'danger' : ''} detail={`${summary.absent} days absent in ${monthName}`} />
        <PunchCard today={todayRow} timeZone={timeZone} onChanged={refresh} compact />
      </div>

      <div className="att-grid-2">
        <article className="att-card">
          <div className="att-card__head"><h2>Attendance calendar</h2></div>
          <AttendanceCalendar
            month={month}
            days={view.days}
            today={today}
            selectedDate={selectedDate}
            onSelect={setSelectedDate}
            loading={view.loading}
            onMonthChange={(step) => setMonth((value) => shiftMonth(value, step))}
          />
          {selected && (
            <div className="emp-day-detail">
              <h3>{formatDay(selected.calendar_date, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
              <dl className="att-detail-list">
                <div><dt>Status</dt><dd><StatusChip status={selected.day_status} /></dd></div>
                <div><dt>Check in</dt><dd>{formatTime(selected.in_time, timeZone)}</dd></div>
                <div><dt>Check out</dt><dd>{formatTime(selected.out_time, timeZone)}</dd></div>
                <div><dt>Working hours</dt><dd>{formatDuration(selected.working_minutes)}</dd></div>
                {selected.leave_type_name && <div><dt>Leave type</dt><dd>{selected.leave_type_name}</dd></div>}
                {selected.holiday_name && <div><dt>Holiday</dt><dd>{selected.holiday_name}</dd></div>}
                {selected.note && <div><dt>Note</dt><dd>{selected.note}</dd></div>}
              </dl>
              {selected.calendar_date <= today && <a className="att-btn att-btn--secondary att-btn--small" href="#/employee/corrections">Request a correction</a>}
            </div>
          )}
        </article>

        <article className="att-card">
          <div className="att-card__head"><div><h2>Recent attendance history</h2><p>{formatDay(month, { month: 'long', year: 'numeric' })}</p></div></div>
          {view.loading && !view.days.length ? <Loading /> : history.length ? (
            <div className="att-table-wrap emp-history">
              <table className="att-table">
                <thead><tr><th>Date</th><th>Status</th><th>Check in</th><th>Check out</th><th>Working hours</th></tr></thead>
                <tbody>
                  {history.map((day) => (
                    <tr key={day.calendar_date} className={day.calendar_date === selectedDate ? 'is-selected' : ''} onClick={() => setSelectedDate(day.calendar_date)}>
                      <td>{formatDay(day.calendar_date)}</td>
                      <td><StatusChip status={day.day_status} /></td>
                      <td>{formatTime(day.in_time, timeZone)}</td>
                      <td>{formatTime(day.out_time, timeZone)}</td>
                      <td>{formatDuration(day.working_minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No attendance yet">Records for this month will appear here.</EmptyState>}
          {summary.missingPunchOut > 0 && <Message tone="warn">You have {summary.missingPunchOut} day(s) with a missing punch-out. HR will review them, or you can <a href="#/employee/corrections">request a correction</a>.</Message>}
        </article>
      </div>
    </>
  )
}
