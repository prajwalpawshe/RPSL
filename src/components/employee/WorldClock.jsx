import { useNow } from './useEmployeeData.js'

const DEFAULT_WORLD_CLOCK = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York']

function cityName(zone) {
  return zone.split('/').pop().replace(/_/g, ' ')
}

function zoneParts(zone, now) {
  try {
    const time = new Intl.DateTimeFormat('en-IN', { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: true }).format(now)
    const day = new Intl.DateTimeFormat('en-IN', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short' }).format(now)
    const offset = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' })
      .formatToParts(now).find((part) => part.type === 'timeZoneName')?.value || ''
    return { time: time.toUpperCase(), day, offset }
  } catch {
    return null
  }
}

// Current time in the office and the ports/offices HR lists in settings.
export default function WorldClock({ zones, officeZone }) {
  const now = useNow(30000)
  const list = (zones?.length ? zones : DEFAULT_WORLD_CLOCK)
  return (
    <article className="att-card">
      <div className="att-card__head"><div><h2>World clock</h2><p>Office time is {officeZone}</p></div></div>
      <ul className="emp-clock">
        {list.map((zone) => {
          const parts = zoneParts(zone, now)
          if (!parts) return null
          return (
            <li key={zone} className={zone === officeZone ? 'is-office' : ''}>
              <span>{cityName(zone)}<small>{parts.offset}</small></span>
              <strong>{parts.time}</strong>
              <small>{parts.day}</small>
            </li>
          )
        })}
      </ul>
    </article>
  )
}
