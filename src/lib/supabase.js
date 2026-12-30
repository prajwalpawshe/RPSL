import { createClient } from '@supabase/supabase-js'
import { createDemoClient } from './demo/client.js'
import { demoRole } from './demo/mode.js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

const hasProject = Boolean(supabaseUrl && supabaseAnonKey)
// Demo mode never creates the real client, so it cannot reach real records.
export const isSupabaseConfigured = Boolean(demoRole) || hasProject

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

function createRealClient() {
  return hasProject ? createClient(supabaseUrl, supabaseAnonKey, { auth: { storage: authStorage } }) : null
}

export const supabase = demoRole ? createDemoClient(demoRole) : createRealClient()
