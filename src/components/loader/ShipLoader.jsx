import './ShipLoader.css'

// One wave, drawn wider than the scene so it can scroll without a gap.
const wave = (y) => `M-60 ${y}q15-7 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0`

export default function ShipLoader({ label = 'Loading…', full = false }) {
  return (
    <div className={`ship-loader${full ? ' is-full' : ''}`} role="status" aria-live="polite">
      <svg viewBox="0 0 120 70" aria-hidden="true">
        <g className="ship-loader__ship">
          <rect x="34" y="27" width="13" height="11" rx="1" fill="#2f74d0" />
          <rect x="49" y="27" width="13" height="11" rx="1" fill="#4ea8c9" />
          <rect x="41.5" y="16" width="13" height="10" rx="1" fill="#e9b44c" />
          <path d="M72 38V20h13v18z" fill="currentColor" />
          <path d="M75 24h7v4h-7z" fill="#2f74d0" />
          <path d="M76 20v-7h5v7z" fill="#f26a21" />
          <path d="M18 38h86l-9 15a6 6 0 0 1-5 3H34a6 6 0 0 1-5-3z" fill="#f26a21" />
        </g>
        <path className="ship-loader__wave" d={wave(56)} />
        <path className="ship-loader__wave is-far" d={wave(63)} />
      </svg>
      <span>{label}</span>
    </div>
  )
}
