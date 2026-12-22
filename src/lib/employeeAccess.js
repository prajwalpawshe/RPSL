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

// Private employee files (leave documents). Opens a short-lived signed URL;
// Storage policies decide who may read the file.
export const EMPLOYEE_BUCKET = 'employee-private'
export const LEAVE_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
export const LEAVE_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024

export async function openEmployeeDocument(path) {
  // Open the tab first so pop-up blockers allow it, then point it at the file.
  // (With "noopener" window.open returns null, so detach the opener instead.)
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  const { data, error } = await supabase.storage.from(EMPLOYEE_BUCKET).createSignedUrl(path, 60)
  if (error) {
    tab?.close()
    throw error
  }
  if (tab) tab.location.href = data.signedUrl
  else window.location.assign(data.signedUrl)
}
