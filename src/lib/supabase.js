import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

const authStorage = {
  getItem(key) {
    const storage = sessionStorage.getItem('rpsl-auth-persistence') === 'session' ? sessionStorage : localStorage
    return storage.getItem(key)
  },
  setItem(key, value) {
    const sessionOnly = sessionStorage.getItem('rpsl-auth-persistence') === 'session'
    const storage = sessionOnly ? sessionStorage : localStorage
    const otherStorage = sessionOnly ? localStorage : sessionStorage
    storage.setItem(key, value)
    otherStorage.removeItem(key)
  },
  removeItem(key) {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  },
}

export function setAuthPersistence(rememberMe) {
  sessionStorage.setItem('rpsl-auth-persistence', rememberMe ? 'local' : 'session')
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, { auth: { storage: authStorage } })
  : null
