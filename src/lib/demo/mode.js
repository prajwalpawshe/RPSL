// Demo mode lets a reviewer open every dashboard without an account. It swaps
// the Supabase client for an in-memory one holding sample data (client.js), so
// nothing in demo mode can read or change real records.
// The value is the role being viewed: 'admin' or 'candidate'. It lasts for this
// browser tab only.

const KEY = 'rpsl-demo'

export const demoRole = typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(KEY)

// The app picks its data client when it loads, so changing mode reloads it.
export function openDemo(route, role = 'admin') {
  const changed = role !== demoRole
  if (changed) sessionStorage.setItem(KEY, role)
  window.location.hash = route
  if (changed) window.location.reload()
}

export function exitDemo(route = '#/login') {
  sessionStorage.removeItem(KEY)
  window.location.hash = route
  window.location.reload()
}
