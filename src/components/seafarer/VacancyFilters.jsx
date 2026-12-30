import './seafarer.css'

const unique = (list, key) => [...new Set(list.map((item) => item[key]).filter(Boolean))].sort()

// Search box, plus rank and vessel lists once any vacancy has them.
export default function VacancyFilters({ vacancies, value, onChange }) {
  const ranks = unique(vacancies, 'rank')
  const vessels = unique(vacancies, 'vessel_type')
  const set = (key) => (event) => onChange({ ...value, [key]: event.target.value })

  return (
    <div className="sf-filters" role="search">
      <input type="search" value={value.text || ''} onChange={set('text')} placeholder="Search role or location" aria-label="Search vacancies" />
      {ranks.length > 0 && <select value={value.rank || ''} onChange={set('rank')} aria-label="Rank"><option value="">All ranks</option>{ranks.map((rank) => <option key={rank}>{rank}</option>)}</select>}
      {vessels.length > 0 && <select value={value.vessel || ''} onChange={set('vessel')} aria-label="Vessel type"><option value="">All vessel types</option>{vessels.map((vessel) => <option key={vessel}>{vessel}</option>)}</select>}
    </div>
  )
}
