import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

const persistenceKey = 'rpsl-auth-persistence'

function usesLocalStorage() {
  return localStorage.getItem(persistenceKey) === 'local'
    || sessionStorage.getItem(persistenceKey) === 'local'
}

const authStorage = {
  getItem(key) {
    if (usesLocalStorage()) return localStorage.getItem(key)
    const value = sessionStorage.getItem(key)
    if (localStorage.getItem(persistenceKey) !== 'local') localStorage.removeItem(key)
    return value
  },
  setItem(key, value) {
    const rememberMe = usesLocalStorage()
    const storage = rememberMe ? localStorage : sessionStorage
    const otherStorage = rememberMe ? sessionStorage : localStorage
    storage.setItem(key, value)
    otherStorage.removeItem(key)
  },
  removeItem(key) {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  },
}

export function setAuthPersistence(rememberMe) {
  sessionStorage.setItem(persistenceKey, rememberMe ? 'local' : 'session')
  if (rememberMe) localStorage.setItem(persistenceKey, 'local')
  else localStorage.removeItem(persistenceKey)
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, { auth: { storage: authStorage } })
  : null
