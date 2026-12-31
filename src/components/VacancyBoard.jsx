import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import './VacancyBoard.css'
import ShipLoader from './loader/ShipLoader.jsx'
import VacancyFilters from './seafarer/VacancyFilters.jsx'
import { AUDIENCES, audienceOf, audienceText, filterVacancies, selectVacancies } from '../lib/seafarer.js'

function formatDate(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))
}

export default function VacancyBoard({ limit, audience }) {
  const group = AUDIENCES.find((item) => item.slug === audience)
  const [vacancies, setVacancies] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState({})
  const listed = group ? vacancies.filter((vacancy) => audienceOf(vacancy) === group.value) : vacancies
  const shown = filterVacancies(listed, filters)

  useEffect(() => {
    let active = true

    async function loadVacancies() {
      if (!supabase) {
        setError('Vacancies are unavailable because Supabase is not configured.')
        setLoading(false)
        return
      }

      try {
        const { data, error: queryError } = await selectVacancies((columns) => {
          const query = supabase.from('vacancies').select(columns).eq('status', 'Open').order('created_at', { ascending: false })
          return limit ? query.limit(limit) : query
        }, 'id,vacancy_code,job_title,department,location,openings,qualification,required_experience_months,description,created_at')
        if (!active) return
        if (queryError) {
          setError(`Unable to load vacancies: ${queryError.message}`)
          return
        }
        setVacancies(data || [])
      } catch (loadError) {
        if (active) setError(`Unable to load vacancies: ${loadError instanceof Error ? loadError.message : 'Please try again.'}`)
      } finally {
        if (active) setLoading(false)
      }
    }

    loadVacancies()
    return () => { active = false }
  }, [limit])

  return (
    <section className="vacancy-board">
      <div className="vacancy-board__inner">
        <header className="vacancy-board__heading">
          <div>
            <p className="vacancy-board__eyebrow">{limit ? 'Recently posted' : 'Join our crew'}</p>
            <h2>{limit ? <>Latest <em>Vacancies</em></> : group ? <>{group.label} <em>Vacancies</em></> : <>Open <em>Positions</em></>}</h2>
            <p>{limit ? 'The newest open roles across RPSL-managed vessels.' : group ? (group.hint ? `Open to both ${group.hint} candidates.` : `Open roles for ${group.label} candidates.`) : 'Explore open roles and find the right position for your next voyage.'}</p>
          </div>
          {limit
            ? <a className="vacancy-board__all" href="#/vacancies">View all vacancies <span aria-hidden="true">→</span></a>
            : <a className="vacancy-board__all" href="#/services">Back to current vacancies <span aria-hidden="true">→</span></a>}
        </header>

        {!limit && <nav className="vacancy-board__tabs" aria-label="Who can apply">
          <a href="#/vacancies" aria-current={group ? undefined : 'page'}>All</a>
          {AUDIENCES.map((item) => <a key={item.slug} href={`#/vacancies/${item.slug}`} aria-current={group === item ? 'page' : undefined}>{item.label}{item.hint && <small>{item.hint}</small>}</a>)}
        </nav>}

        {loading && <ShipLoader label="Loading open vacancies…" />}
        {error && <p className="vacancy-board__message is-error" role="alert">{error}</p>}
        {!loading && !error && listed.length === 0 && (
          <p className="vacancy-board__message">There are no open {group ? `${group.label} ` : ''}vacancies right now. Please check back soon.</p>
        )}

        {!limit && !loading && !error && listed.length > 0 && <VacancyFilters vacancies={listed} value={filters} onChange={setFilters} />}
        {!loading && !error && listed.length > 0 && !shown.length && <p className="vacancy-board__message">No vacancies match your search.</p>}

        {!loading && !error && listed.length > 0 && (
          <div className="vacancy-board__list">
            {shown.map((vacancy) => (
              <article className="vacancy-card" key={vacancy.id}>
                <div className="vacancy-card__topline">
                  <span>{vacancy.vacancy_code || 'RPSL VACANCY'}</span>
                  {vacancy.created_at && <time dateTime={vacancy.created_at}>Posted {formatDate(vacancy.created_at)}</time>}
                </div>
                <h3>{vacancy.job_title}</h3>
                <p className="vacancy-card__department">{vacancy.department} · {vacancy.location || 'Location to be confirmed'}</p>
                {vacancy.description && <p className="vacancy-card__description">{vacancy.description}</p>}
                <dl>
                  <div><dt>Openings</dt><dd>{vacancy.openings}</dd></div>
                  {audienceOf(vacancy) && <div><dt>Who can apply</dt><dd>{audienceText(audienceOf(vacancy))}</dd></div>}
                  {vacancy.rank && <div><dt>Rank</dt><dd>{vacancy.rank}</dd></div>}
                  {vacancy.vessel_type && <div><dt>Vessel</dt><dd>{vacancy.vessel_type}</dd></div>}
                  {vacancy.joining_date && <div><dt>Joining</dt><dd>{formatDate(vacancy.joining_date)}</dd></div>}
                  {vacancy.qualification && <div><dt>Qualification</dt><dd>{vacancy.qualification}</dd></div>}
                  {vacancy.required_experience_months != null && <div><dt>Experience</dt><dd>{vacancy.required_experience_months} months</dd></div>}
                </dl>
                <a className="vacancy-card__apply" href="#/login">Sign in to apply <span aria-hidden="true">→</span></a>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
