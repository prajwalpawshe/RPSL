// Sets --app-height to the real visible height of the browser window.
// Some mobile browsers report 100svh/100vh smaller or larger than what is
// actually on screen, which left a dark gap under the home page video.
// window.innerHeight is always the visible area, so full-screen sections
// use var(--app-height) and stay edge to edge.

export function watchAppHeight() {
  if (typeof window === 'undefined') return () => {}
  const root = document.documentElement
  let frame = 0
  const apply = () => {
    frame = 0
    root.style.setProperty('--app-height', `${window.innerHeight}px`)
  }
  const schedule = () => {
    if (!frame) frame = window.requestAnimationFrame(apply)
  }
  apply()
  window.addEventListener('resize', schedule)
  window.addEventListener('orientationchange', schedule)
  window.addEventListener('pageshow', schedule)
  return () => {
    window.removeEventListener('resize', schedule)
    window.removeEventListener('orientationchange', schedule)
    window.removeEventListener('pageshow', schedule)
    if (frame) window.cancelAnimationFrame(frame)
  }
}
