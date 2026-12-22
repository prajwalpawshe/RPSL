import { formatDay, formatDuration, formatTime, summarizeMonth } from '../../lib/attendance.js'
import { EmptyState, Loading, Message, StatCard, StatusChip } from '../attendance/AttendanceUI.jsx'
import PunchCard from './PunchCard.jsx'
import Announcements from './Announcements.jsx'
import WorldClock from './WorldClock.jsx'
import { useMyLeaveRequests } from './useEmployeeData.js'

export default function EmployeeDashboard({ settings, timeZone, today, current, todayRow, version, refresh }) {
  const summary = summarizeMonth(current.days.filter((day) => day.calendar_date <= today))
  const leave = useMyLeaveRequests(version)
  const pending = leave.requests.filter((request) => request.status === 'Pending')
  const upcoming = leave.requests.filter((request) => request.status === 'Approved' && request.end_date >= today).slice(0, 3)

  return (
    <>
      <Message tone="error" onRetry={refresh}>{current.error}</Message>
      <div className="emp-dashboard__top">
        <PunchCard today={todayRow} timeZone={timeZone} onChanged={refresh} />
        <article className="att-card">
          <div className="att-card__head"><div><h2>Today</h2><p>{formatDay(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div><StatusChip status={todayRow?.day_status} /></div>
          {current.loading && !current.days.length ? <Loading /> : (
            <dl className="att-detail-list">
              <div><dt>Punch in</dt><dd>{formatTime(todayRow?.in_time, timeZone)}</dd></div>
              <div><dt>Punch out</dt><dd>{formatTime(todayRow?.out_time, timeZone)}</dd></div>
              <div><dt>Working time</dt><dd>{formatDuration(todayRow?.working_minutes)}</dd></div>
              {todayRow?.holiday_name && <div><dt>Holiday</dt><dd>{todayRow.holiday_name}</dd></div>}
            </dl>
          )}
        </article>
      </div>

      <h2 className="emp-section-title">This month</h2>
      <div className="att-stats">
        <StatCard label="Attendance rate" value={`${summary.attendanceRate}%`} detail={`${summary.attendedDays} of ${summary.workingDays} working days`} />
        <StatCard label="Present" value={summary.present} detail="On-time days" />
        <StatCard label="Late arrivals" value={summary.late} tone={summary.late ? 'warn' : ''} detail="After the grace period" />
        <StatCard label="Half days" value={summary.halfDay} detail="Below half-day hours" />
        <StatCard label="Leave" value={summary.leave} detail="Approved leave days" />
        <StatCard label="Absences" value={summary.absent} tone={summary.absent ? 'danger' : ''} detail={summary.missingPunchOut ? `${summary.missingPunchOut} missing punch-out` : 'Working days without attendance'} />
      </div>

      <div className="emp-dashboard__bottom">
        <Announcements timeZone={timeZone} />
        <WorldClock zones={settings?.world_clock_zones} officeZone={timeZone} />
      </div>

      <div className="emp-dashboard__bottom">
        <article className="att-card">
          <div className="att-card__head"><div><h2>Pending leave requests</h2><p>Waiting for HR review</p></div><a className="att-btn att-btn--secondary att-btn--small" href="#/employee/leave">Apply for leave</a></div>
          <Message tone="error">{leave.error}</Message>
          {leave.loading ? <Loading /> : pending.length ? (
            <ul className="emp-list">
              {pending.map((request) => (
                <li key={request.id}><div><strong>{request.leave_type?.name}</strong><small>{formatDay(request.start_date)} – {formatDay(request.end_date)}</small></div><StatusChip status="Pending" /></li>
              ))}
            </ul>
          ) : <EmptyState title="No pending requests" />}
        </article>
        <article className="att-card">
          <div className="att-card__head"><div><h2>Upcoming approved leave</h2><p>Shown on your calendar</p></div><a className="att-btn att-btn--secondary att-btn--small" href="#/employee/attendance">View calendar</a></div>
          {leave.loading ? <Loading /> : upcoming.length ? (
            <ul className="emp-list">
              {upcoming.map((request) => (
                <li key={request.id}><div><strong>{request.leave_type?.name}</strong><small>{formatDay(request.start_date)} – {formatDay(request.end_date)}</small></div><StatusChip status="Leave" /></li>
              ))}
            </ul>
          ) : <EmptyState title="No upcoming leave" />}
        </article>
      </div>
    </>
  )
}
