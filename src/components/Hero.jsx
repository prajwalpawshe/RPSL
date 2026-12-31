import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Globe } from './icons.jsx'
import { supabase } from '../lib/supabase.js'
import './Hero.css'

const assetUrl = (path) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`

const pageContent = {
  home: {
    video: assetUrl('/ship-aerial.mp4'),
    note: ['Maritime careers', 'Opportunities across managed vessels'],
    title: <>Build a Career.<br /><em>Sail</em> the World.</>,
    sub: 'RPSL provides seafaring vacancies across its cargo, supply and offshore vessel fleet for qualified Indian seafarers.',
    cta: 'View current vacancies',
    routeLabel: 'Recruitment status',
    origin: 'GP Rating',
    destination: 'Deck & Engine',
    voyage: 'Openings RPS-2026',
  },
  services: {
    video: assetUrl('/ship-services.mp4'),
    note: ['Current openings', 'Selected by vessel and rank'],
    title: <>Current<br /><em>Shipboard</em> Vacancies.</>,
    sub: 'Explore vacancies for GP Rating, Open CDC candidates, deck crew, engine crew and experienced seafarers on RPSL vessels.',
    cta: 'Apply for a vacancy',
    routeLabel: 'Hiring availability',
    origin: 'Cargo vessels',
    destination: 'Supply vessels',
    voyage: 'Multiple openings',
  },
  network: {
    video: assetUrl('/ship-network.mp4'),
    note: ['GP Rating careers', 'Training and sea experience'],
    title: <>Start at Sea.<br /><em>Grow</em> Worldwide.</>,
    sub: 'GP Rating candidates can begin a professional maritime career through vessel-based vacancies, guided operations and advancement opportunities.',
    cta: 'Check GP Rating openings',
    href: '#/vacancies/gp-rating',
    routeLabel: 'Candidate pathway',
    origin: 'GP Rating',
    destination: 'Ratings & Officers',
    voyage: 'Career progression',
  },
  about: {
    video: assetUrl('/ship-about.mp4'),
    note: ['Open CDC opportunities', 'For eligible seafarers'],
    title: <>Open CDC.<br /><em>Open</em> Possibilities.</>,
    sub: 'Candidates with a valid CDC and the required certificates can apply for suitable deck and engine vacancies on RPSL vessels.',
    cta: 'Find CDC vacancies',
    href: '#/vacancies/open-cdc',
    routeLabel: 'Candidate availability',
    origin: 'Open CDC',
    destination: 'Vessel assignment',
    voyage: 'Document verified',
  },
  fleet: {
    video: assetUrl('/ship-fleet.mp4'),
    note: ['RPSL vessel team', 'Cargo and supply vessels'],
    title: <>Work Where<br /><em>Progress</em> Happens.</>,
    sub: 'Discover career opportunities across RPSL-managed cargo vessels, offshore supply vessels and other commercial maritime operations.',
    cta: 'Explore vessel roles',
    routeLabel: 'Vessel deployment',
    origin: 'Cargo vessel',
    destination: 'Supply vessel',
    voyage: 'Active fleet',
  },
}

export default function Hero({ page = 'home' }) {
  const videoRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [vacancies, setVacancies] = useState([])
  const [vacancyError, setVacancyError] = useState('')
  const content = pageContent[page] || pageContent.home

  useEffect(() => {
    if (page !== 'services') return undefined

    let active = true
    async function loadVacancies() {
      if (!supabase) {
        setVacancyError('Vacancies are unavailable because Supabase is not configured.')
        return
      }

      const { data, error } = await supabase
        .from('vacancies')
        .select('id,job_title,department,location,openings,created_at')
        .eq('status', 'Open')
        .order('created_at', { ascending: false })
        .limit(3)

      if (!active) return
      if (error) {
        setVacancyError(`Unable to load current vacancies: ${error.message}`)
        return
      }
      setVacancyError('')
      setVacancies(data || [])
    }

    loadVacancies()
    const channel = supabase?.channel('public-current-vacancies')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vacancies' }, loadVacancies)
      .subscribe()

    return () => {
      active = false
      if (channel) supabase.removeChannel(channel)
    }
  }, [page])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    setReady(false)
    video.load()

    const play = video.play()
    if (play?.catch) play.catch(() => {})

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      video.pause()
      setReady(true)
    }
  }, [page])

  return (
      <section className="hero">
        <div className="hero__media">
          <video
            ref={videoRef}
            className={`hero__video ${ready ? 'is-ready' : ''}`}
            key={page}
            src={content.video}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden="true"
            onCanPlay={() => setReady(true)}
          />
          <div className="hero__scrim" aria-hidden="true" />
          <div className="hero__rules" aria-hidden="true"><span /><span /><span /></div>
        </div>

        <div className="hero__inner">
          <div className="hero__lead">
            <p className="hero__note">
              <Globe className="hero__note-icon" />
              <span>{content.note[0]}<br />{content.note[1]}</span>
            </p>

            <h1 className="hero__title">{content.title}</h1>

            <p className="hero__sub">
              {content.sub}
            </p>

            <div className="hero__cta">
              <a className="btn btn--flame hero__go" href={content.href || (page === 'services' ? '#/vacancies' : '#/services')}>
                {content.cta}
                <span className="hero__go-dot" aria-hidden="true"><ArrowRight /></span>
              </a>
            </div>
          </div>

          <aside className="hero__route" aria-label="Live route status">
            <p className="route__label"><span /> {content.routeLabel}</p>
            <div className="route__ports">
              <div><small>Candidate</small><strong>{content.origin}</strong></div>
              <div className="route__line"><i /></div>
              <div><small>Vessel role</small><strong>{content.destination}</strong></div>
            </div>
            <div className="route__meta">
              <span>{content.voyage}</span>
            </div>
            {page === 'services' && (
              <div className="route__vacancies">
                <p>Latest open vacancies</p>
                {vacancyError
                  ? <span className="route__vacancies-empty" role="alert">{vacancyError}</span>
                  : vacancies.length
                    ? <ul>
                      {vacancies.map((vacancy) => (
                        <li key={vacancy.id}>
                          <a href="#/vacancies">
                            <strong>{vacancy.job_title}</strong>
                            <span>{vacancy.department} · {vacancy.location || 'Location to be confirmed'} · {vacancy.openings} opening{vacancy.openings === 1 ? '' : 's'}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                    : <span className="route__vacancies-empty">Opening vacancy soon</span>}
                <a className="route__vacancies-link" href="#/vacancies">View all vacancies <ArrowRight /></a>
              </div>
            )}
          </aside>
        </div>

        <div className="hero__foot">
          <span className="hero__watermark" aria-hidden="true">RPSL</span>
          <div className="hero__metrics">
            <div><strong>24/7</strong><span>Candidate support</span></div>
            {page === 'about'
              ? <div><strong>CDC</strong><span>Open CDC opportunities</span></div>
              : <>
                <div><strong>GP</strong><span>Rating opportunities</span></div>
                <div><strong>CDC</strong><span>Open candidate roles</span></div>
              </>}
          </div>
        </div>
      </section>
  )
}
