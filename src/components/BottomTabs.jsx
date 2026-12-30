// App-style tab bar, shown on phones only (see styles/glass.css).
export default function BottomTabs({ label, tabs }) {
  return (
    <nav className="app-tabs" aria-label={label}>
      {tabs.map((tab) => (
        <button type="button" key={tab.label} className={tab.active ? 'is-active' : ''} aria-current={tab.active ? 'page' : undefined} onClick={tab.onSelect}>
          <span aria-hidden="true">{tab.icon}</span>{tab.label}
        </button>
      ))}
    </nav>
  )
}
