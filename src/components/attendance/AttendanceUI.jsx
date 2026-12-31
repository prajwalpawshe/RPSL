import { buildCalendarGrid, formatDay, statusTone } from '../../lib/attendance.js'
import './attendance.css'
import ShipLoader from '../loader/ShipLoader.jsx'

const legend = ['Present', 'Late', 'Half Day', 'Leave', 'Absent', 'Weekly Off', 'Holiday', 'Logged In', 'Missing Punch Out']
const weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export function StatusChip({ status }) {
  if (!status) return <span className="att-chip att-chip--none">Not marked</span>
  return <span className={`att-chip att-chip--${statusTone(status)}`}>{status}</span>
}

export function Message({ tone = 'info', children, onRetry }) {
  if (!children) return null
  return (
    <div className={`att-message att-message--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onRetry && <button type="button" onClick={onRetry}>Retry</button>}
    </div>
  )
}

export function StatCard({ label, value, detail, tone }) {
  return (
    <article className={`att-stat${tone ? ` att-stat--${tone}` : ''}`}>
      <p>{label}</p>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  )
}

export function EmptyState({ title, children }) {
  return (
    <div className="att-empty">
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  )
}

export function Loading({ children = 'Loading…' }) {
  return <ShipLoader label={children} />
}

export function AttendanceCalendar({ month, days, today, selectedDate, onSelect, onMonthChange, loading }) {
  const weeks = buildCalendarGrid(month, days)
  return (
    <div className="att-calendar">
      <div className="att-calendar__nav">
        <button type="button" onClick={() => onMonthChange(-1)} aria-label="Previous month">‹</button>
        <strong aria-live="polite">{formatDay(month, { month: 'long', year: 'numeric' })}</strong>
        <button type="button" onClick={() => onMonthChange(1)} aria-label="Next month">›</button>
      </div>
      <div className={`att-calendar__grid${loading ? ' is-loading' : ''}`} role="grid" aria-label="Attendance calendar">
        <div className="att-calendar__row" role="row">
          {weekdays.map((day) => <span key={day} className="att-calendar__weekday" role="columnheader">{day}</span>)}
        </div>
        {weeks.map((week) => (
          <div className="att-calendar__row" role="row" key={week[0].date}>
            {week.map((cell) => {
              const status = cell.day?.day_status
              const classes = [
                'att-day',
                cell.inMonth ? `att-day--${statusTone(status)}` : 'att-day--outside',
                cell.date === today ? 'is-today' : '',
                cell.date === selectedDate ? 'is-selected' : '',
              ].filter(Boolean).join(' ')
              return (
                <button
                  type="button"
                  role="gridcell"
                  key={cell.date}
                  className={classes}
                  disabled={!cell.inMonth}
                  aria-selected={cell.date === selectedDate}
                  aria-label={`${formatDay(cell.date, { day: 'numeric', month: 'long' })}${status ? `: ${status}` : ''}`}
                  onClick={() => onSelect?.(cell.date)}
                >
                  {Number(cell.date.slice(8))}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <ul className="att-legend" aria-label="Legend">
        {legend.map((status) => <li key={status}><StatusChip status={status} /></li>)}
      </ul>
    </div>
  )
}
