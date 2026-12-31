// Floating app-style tab bar, shown on phones only (see styles/glass.css).
const icons = {
  home: <path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-6h4v6" />,
  vacancies: <><circle cx="12" cy="5.5" r="2.5" /><path d="M12 8v13M8 11h8M4 14c0 4 3.5 7 8 7s8-3 8-7" /></>,
  applications: <><rect x="5" y="4" width="14" height="17" rx="2.5" /><path d="M9 3h6v3H9zM8.5 13.5l2.5 2.5 4.5-5" /></>,
  documents: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M8.5 13h7M8.5 17h5" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4.5 21c.8-4.2 3.8-6 7.5-6s6.700 1.8 7.5 6" /></>,
  attendance: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
  leave: <path d="M21 4 3 11l7 2.500L12.500 21zM10 13.500 21 4" />,
  fix: <path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 3L8 18.500zM14.500 6l3 3" />,
  people: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c.6-3.600 3.200-5.500 6.500-5.500s5.900 1.900 6.500 5.500M16 4.800a3.500 3.500 0 0 1 0 6.400M18.500 15c1.700.8 2.700 2.500 3 5" /></>,
  more: <path d="M5 7h14M5 12h14M5 17h14" />,
  overview: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
  payroll: <><path d="M5 7h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11v3" /><path d="M20 11.5h-4a2 2 0 0 0 0 4h4" /></>,
  announcements: <><path d="M4 10v4h3.5L17 19V5L7.5 10z" /><path d="M7.5 14 9 20h3M20 9.5v5" /></>,
  holidays: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>,
  settings: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2.2" /><circle cx="9" cy="17" r="2.2" /></>,
  workspace: <><rect x="3.5" y="8" width="17" height="12" rx="2.5" /><path d="M9 8V5.500A1.500 1.500 0 0 1 10.500 4h3A1.500 1.500 0 0 1 15 5.500V8M3.500 13h17" /></>,
}

export function TabIcon({ name }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{icons[name]}</svg>
}

export default function BottomTabs({ label, tabs }) {
  const active = tabs.findIndex((tab) => tab.active)

  return (
    <nav className="app-tabs" aria-label={label} style={{ '--count': tabs.length, '--index': Math.max(active, 0) }}>
      {active >= 0 && <i className="app-tabs__highlight" aria-hidden="true" />}
      {tabs.map((tab) => (
        <button type="button" key={tab.label} className={tab.active ? 'is-active' : ''} aria-current={tab.active ? 'page' : undefined} onClick={tab.onSelect}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{icons[tab.icon]}</svg>
          {tab.label}
        </button>
      ))}
    </nav>
  )
}
