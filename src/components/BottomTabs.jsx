import { Anchor, BriefcaseBusiness, CalendarDays, ClipboardCheck, Clock, FileText, House, LayoutDashboard, Megaphone, Menu, PencilLine, Settings, TreePalm, UserRound, UsersRound, Wallet } from 'lucide-react'
// Floating app-style tab bar, shown on phones only (see styles/glass.css).
const icons = {
  home: House,
  vacancies: Anchor,
  applications: ClipboardCheck,
  documents: FileText,
  profile: UserRound,
  attendance: Clock,
  leave: CalendarDays,
  fix: PencilLine,
  people: UsersRound,
  more: Menu,
  overview: LayoutDashboard,
  payroll: Wallet,
  announcements: Megaphone,
  holidays: TreePalm,
  settings: Settings,
  workspace: BriefcaseBusiness,
}

export function TabIcon({ name }) {
  const Glyph = icons[name]
  return Glyph ? <Glyph aria-hidden="true" /> : null
}

export default function BottomTabs({ label, tabs }) {
  const active = tabs.findIndex((tab) => tab.active)

  return (
    <nav className="app-tabs" aria-label={label} style={{ '--count': tabs.length, '--index': Math.max(active, 0) }}>
      {active >= 0 && <i className="app-tabs__highlight" aria-hidden="true" />}
      {tabs.map((tab) => (
        <button type="button" key={tab.label} className={tab.active ? 'is-active' : ''} aria-current={tab.active ? 'page' : undefined} onClick={tab.onSelect}>
          <TabIcon name={tab.icon} />
          {tab.label}
        </button>
      ))}
    </nav>
  )
}
