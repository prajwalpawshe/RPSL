import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { errorMessage } from '../../lib/attendance.js'

/** Day-by-day attendance for the signed-in employee (or employeeId for HR). */
export function useCalendar(month, version = 0, employeeId = null) {
  const [result, setResult] = useState({ days: [], loading: true, error: '', month })

  useEffect(() => {
    if (!month) return undefined // caller already has this month's data
    let active = true
    setResult((current) => ({ ...current, loading: true, error: '' }))
    supabase.rpc('get_attendance_calendar', { p_employee_id: employeeId, p_month: month })
      .then(({ data, error }) => {
        if (!active) return
        if (error) setResult({ days: [], loading: false, error: errorMessage(error, 'Unable to load attendance.'), month })
        else setResult({ days: data || [], loading: false, error: '', month })
      })
      .catch((error) => {
        if (active) setResult({ days: [], loading: false, error: errorMessage(error, 'Unable to load attendance.'), month })
      })
    return () => { active = false }
  }, [month, version, employeeId])

  return result
}

/** The signed-in employee's leave requests. */
export function useMyLeaveRequests(version = 0) {
  const [result, setResult] = useState({ requests: [], loading: true, error: '' })

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('leave_requests')
      .select('id,start_date,end_date,reason,status,reviewer_comments,reviewed_at,created_at,document_path,leave_type:leave_types(name)')
      .order('created_at', { ascending: false })
      .limit(100)
    return error
      ? { requests: [], loading: false, error: errorMessage(error, 'Unable to load leave requests.') }
      : { requests: data || [], loading: false, error: '' }
  }, [])

  useEffect(() => {
    let active = true
    load()
      .then((next) => { if (active) setResult(next) })
      .catch((error) => { if (active) setResult({ requests: [], loading: false, error: errorMessage(error) }) })
    return () => { active = false }
  }, [load, version])

  return result
}

/** Re-renders every `interval` ms; used for live "working for" timers. */
export function useNow(interval = 30000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval)
    return () => window.clearInterval(timer)
  }, [interval])
  return now
}
