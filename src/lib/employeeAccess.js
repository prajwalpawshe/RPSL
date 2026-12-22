// Loads who the signed-in user is for the employee portal and HR workspace.
// These checks only decide which screen to show. The database (RLS and the
// security-definer functions) is what actually enforces access.
import { supabase } from './supabase.js'

// Must match public.can_manage_employees().
export const HR_ROLES = ['super_admin', 'admin', 'company_admin', 'hr_admin', 'hr_manager']

// Must match public.has_staff_access(); these roles may open the recruitment dashboard.
export const RECRUITMENT_STAFF_ROLES = [
  'super_admin', 'admin', 'company_admin', 'hr_admin', 'hr_manager',
  'recruitment_executive', 'document_verification_executive', 'viewer',
]

export function canManageEmployees(profile) {
  return Boolean(profile?.is_active && HR_ROLES.includes(profile.role))
}

// Must match public.current_employee_id().
export function isActiveEmployee(profile, employee) {
  return Boolean(profile?.is_active && profile.role !== 'candidate' && employee?.employment_status === 'Active')
}

export async function loadAccess(userId) {
  const [profileResult, employeeResult] = await Promise.all([
    supabase.from('profiles').select('id,full_name,email,role,is_active').eq('id', userId).maybeSingle(),
    supabase
      .from('employee_profiles')
      .select('id,employee_code,full_name,work_email,phone,designation,joining_date,employment_status,department:departments(name)')
      .eq('user_id', userId)
      .maybeSingle(),
  ])
  if (profileResult.error) throw profileResult.error
  if (employeeResult.error) throw employeeResult.error
  return { profile: profileResult.data, employee: employeeResult.data }
}

export async function loadOfficeSettings() {
  const { data, error } = await supabase.from('office_settings').select('*').eq('id', 1).maybeSingle()
  if (error) throw error
  return data
}
