// Vacancy approval states. Must match supabase/migrations/…_vacancy_approval.sql,
// which is what actually enforces who may publish.
import { supabase } from './supabase.js'

// Matches public.can_manage_admin().
export const APPROVER_ROLES = ['super_admin', 'admin']

export const APPROVAL_LABELS = {
  draft: 'Draft',
  pending_approval: 'Awaiting approval',
  changes_requested: 'Changes requested',
  rejected: 'Rejected',
  approved: 'Approved',
}

// What to show for a vacancy: its live status once approved, else its review state.
export function vacancyState(vacancy) {
  if (vacancy.status === 'Open') return { label: 'Published', tone: 'status-selected' }
  const review = vacancy.approval_status
  if (!review || review === 'approved') return { label: vacancy.status, tone: 'status-on-hold' }
  const tones = { pending_approval: 'status-documents-pending', changes_requested: 'status-under-review', rejected: 'status-rejected' }
  return { label: APPROVAL_LABELS[review], tone: tones[review] || 'status-on-hold' }
}

// False until the approval migration has been run on the database.
export async function approvalEnabled() {
  const { error } = await supabase.from('vacancies').select('approval_status').limit(1)
  return !error
}
