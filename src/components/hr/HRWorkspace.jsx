import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase.js'
import { DEFAULT_TIMEZONE, errorMessage, todayInZone } from '../../lib/attendance.js'
import { Loading, Message } from '../attendance/AttendanceUI.jsx'
import HROverview from './HROverview.jsx'
import HREmployees from './HREmployees.jsx'
import HRAttendance from './HRAttendance.jsx'
import HRLeaves from './HRLeaves.jsx'
import HRPayroll from './HRPayroll.jsx'
import HRHolidays from './HRHolidays.jsx'
import HRSettings from './HRSettings.jsx'
import HRCorrections from './HRCorrections.jsx'
import HRAnnouncements from './HRAnnouncements.jsx'
import './hr.css'

export { HR_SECTIONS } from './sections.js'

export default function HRWorkspace({ section, previewMode = false, onNavigate }) {
  const [context, setContext] = useState({ loading: true, error: '', settings: null, departments: [], currentEmployeeId: null })
  const [version, setVersion] = useState(0)

  const loadContext = useCallback(async () => {
    const [settingsResult, departmentsResult, employeeResult] = await Promise.all([
      supabase.from('office_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('departments').select('id,name,code,is_active').order('name'),
      supabase.rpc('current_employee_id'),
    ])
    const error = settingsResult.error || departmentsResult.error
    return {
      loading: false,
      error: error ? errorMessage(error, 'Unable to load HR settings.') : '',
      settings: settingsResult.data,
      departments: departmentsResult.data || [],
      currentEmployeeId: employeeResult.data || null,
    }
  }, [])

  useEffect(() => {
    if (previewMode || !supabase) return undefined
    let active = true
    loadContext()
      .then((next) => { if (active) setContext(next) })
      .catch((error) => { if (active) setContext((current) => ({ ...current, loading: false, error: errorMessage(error) })) })
    return () => { active = false }
  }, [loadContext, previewMode, version])

  if (previewMode || !supabase) {
    return (
      <div className="att-scope hr-workspace">
        <Message tone="warn">The HR workspace works with live employee records only. Connect Supabase and sign in with an HR or admin account to use it.</Message>
      </div>
    )
  }

  if (context.loading) return <div className="att-scope hr-workspace"><Loading>Loading HR workspace…</Loading></div>

  const timeZone = context.settings?.timezone || DEFAULT_TIMEZONE
  const shared = {
    timeZone,
    today: todayInZone(timeZone),
    settings: context.settings,
    departments: context.departments,
    currentEmployeeId: context.currentEmployeeId,
    reloadContext: () => setVersion((value) => value + 1),
    onNavigate,
  }

  return (
    <div className="att-scope hr-workspace">
      <Message tone="error" onRetry={shared.reloadContext}>{context.error}</Message>
      {section === 'overview' && <HROverview {...shared} />}
      {section === 'employees' && <HREmployees {...shared} />}
      {section === 'attendance' && <HRAttendance {...shared} />}
      {section === 'leaves' && <HRLeaves {...shared} />}
      {section === 'corrections' && <HRCorrections {...shared} />}
      {section === 'announcements' && <HRAnnouncements {...shared} />}
      {section === 'payroll' && <HRPayroll {...shared} />}
      {section === 'holidays' && <HRHolidays {...shared} />}
      {section === 'settings' && <HRSettings {...shared} />}
    </div>
  )
}
