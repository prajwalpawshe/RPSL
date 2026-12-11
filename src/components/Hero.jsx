import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Globe } from './icons.jsx'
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
  const content = pageContent[page] || pageContent.home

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
      <section className="hero" id="main">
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
              <a className="btn btn--flame hero__go" href="#/services">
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
              <strong>68% complete</strong>
            </div>
          </aside>
        </div>

        <div className="hero__foot">
          <span className="hero__watermark" aria-hidden="true">RPSL</span>
          <div className="hero__metrics">
            <div><strong>24/7</strong><span>Candidate support</span></div>
            <div><strong>GP</strong><span>Rating opportunities</span></div>
            <div><strong>CDC</strong><span>Open candidate roles</span></div>
          </div>
        </div>
      </section>
  )
}
