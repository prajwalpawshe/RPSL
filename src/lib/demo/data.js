// Sample records for demo mode. Every name, address and number is made up.
import { DEFAULT_TIMEZONE, addDays, todayInZone } from '../attendance.js'

export const today = todayInZone(DEFAULT_TIMEZONE)
const at = (date, time) => new Date(`${date}T${time}:00+05:30`).toISOString()
const daysAgo = (n, time = '10:00') => at(addDays(today, -n), time)

export const ADMIN_USER = 'demo-user-admin'
export const CANDIDATE_USER = 'demo-user-c1'
export const ADMIN_EMPLOYEE = 'demo-emp-1'

const people = [
  ['demo-emp-1', ADMIN_USER, 'RPSL-E001', 'Demo Main Admin', 'super_admin', 'demo-dep-hr', 'Administrator'],
  ['demo-emp-2', 'demo-user-e2', 'RPSL-E002', 'Neha Kulkarni', 'hr_manager', 'demo-dep-hr', 'HR Manager'],
  ['demo-emp-3', 'demo-user-e3', 'RPSL-E003', 'Amit Verma', 'employee', 'demo-dep-ops', 'Operations Executive'],
  ['demo-emp-4', 'demo-user-e4', 'RPSL-E004', 'Priya Menon', 'employee', 'demo-dep-crew', 'Crewing Officer'],
  ['demo-emp-5', 'demo-user-e5', 'RPSL-E005', 'Sameer Shaikh', 'employee', 'demo-dep-ops', 'Accounts Assistant'],
  ['demo-emp-6', 'demo-user-e6', 'RPSL-E006', 'Ritika Joshi', 'employee', 'demo-dep-crew', 'Documentation Executive'],
]

const candidates = [
  ['c1', 'Arjun Patel', 'GP Rating', 'Mumbai', 'Under Review', 'v1'],
  ['c2', 'Rohan Deshmukh', 'Open CDC', 'Goa', 'New Application', 'v2'],
  ['c3', 'Karthik Nair', 'Engine', 'Kochi', 'Shortlisted', 'v2'],
  ['c4', 'Sahil Khan', 'Deck', 'Pune', 'Interview Scheduled', 'v3'],
  ['c5', 'Vikas Sharma', 'Open CDC', 'Surat', 'Documents Pending', 'v1'],
  ['c6', 'Mohammed Imran', 'GP Rating', 'Chennai', 'Selected', 'v1'],
]

export function createTables() {
  const email = (name) => `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`
  return {
    profiles: [
      ...people.map(([, userId, , name, role]) => ({ id: userId, full_name: name, email: email(name), role, is_active: true, created_at: daysAgo(200) })),
      ...candidates.map(([id, name]) => ({ id: `demo-user-${id}`, full_name: name, email: email(name), role: 'candidate', is_active: true, created_at: daysAgo(40) })),
    ],
    employee_profiles: people.map(([id, userId, code, name, , department, designation], index) => ({
      id, user_id: userId, employee_code: code, full_name: name, work_email: email(name), phone: `+9190000000${index + 10}`,
      designation, joining_date: addDays(today, -400 + index * 20), employment_status: 'Active', department_id: department,
    })),
    departments: [
      { id: 'demo-dep-crew', name: 'Crewing', code: 'CRW', is_active: true },
      { id: 'demo-dep-hr', name: 'Human Resources', code: 'HR', is_active: true },
      { id: 'demo-dep-ops', name: 'Operations', code: 'OPS', is_active: true },
    ],
    office_settings: [{
      id: 1, office_name: 'RPSL Head Office', timezone: DEFAULT_TIMEZONE, standard_start_time: '09:30:00', standard_end_time: '18:30:00',
      late_grace_minutes: 15, break_minutes: 60, half_day_threshold_minutes: 240, weekly_offs: [0], working_days: [1, 2, 3, 4, 5, 6],
      overnight_shifts_enabled: false, world_clock_zones: ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London'],
    }],
    holidays: [
      { id: 'demo-hol-1', holiday_date: `${today.slice(0, 4)}-01-26`, name: 'Republic Day', is_optional: false },
      { id: 'demo-hol-2', holiday_date: `${today.slice(0, 4)}-08-15`, name: 'Independence Day', is_optional: false },
      { id: 'demo-hol-3', holiday_date: `${today.slice(0, 4)}-10-02`, name: 'Gandhi Jayanti', is_optional: false },
    ],
    leave_types: [
      { id: 'demo-lt-1', name: 'Casual Leave', code: 'CL', is_paid: true, is_active: true },
      { id: 'demo-lt-2', name: 'Sick Leave', code: 'SL', is_paid: true, is_active: true },
      { id: 'demo-lt-3', name: 'Unpaid Leave', code: 'UL', is_paid: false, is_active: true },
    ],
    leave_requests: [
      { id: 'demo-lr-1', employee_id: 'demo-emp-3', leave_type_id: 'demo-lt-1', start_date: addDays(today, 3), end_date: addDays(today, 4), reason: 'Family function', status: 'Pending', created_at: daysAgo(1) },
      { id: 'demo-lr-2', employee_id: 'demo-emp-4', leave_type_id: 'demo-lt-2', start_date: today, end_date: today, reason: 'Fever', status: 'Approved', reviewed_at: daysAgo(0, '08:00'), created_at: daysAgo(1) },
      { id: 'demo-lr-3', employee_id: ADMIN_EMPLOYEE, leave_type_id: 'demo-lt-1', start_date: addDays(today, 10), end_date: addDays(today, 11), reason: 'Personal work', status: 'Approved', reviewed_at: daysAgo(2), created_at: daysAgo(3) },
    ],
    attendance_correction_requests: [
      { id: 'demo-cr-1', employee_id: 'demo-emp-5', attendance_date: addDays(today, -2), requested_punch_in: daysAgo(2, '09:30'), requested_punch_out: daysAgo(2, '18:30'), reason: 'Forgot to punch out', status: 'Pending', created_at: daysAgo(1) },
    ],
    attendance_records: [{ id: 'demo-ar-1', employee_id: 'demo-emp-5', attendance_date: addDays(today, -2), status: 'Missing Punch Out' }],
    attendance_adjustments: [],
    office_announcements: [
      { id: 'demo-an-1', title: 'Welcome to the demo', message: 'This workspace is filled with sample data for review.', status: 'Published', publish_at: daysAgo(1), created_at: daysAgo(1), updated_at: daysAgo(1) },
    ],
    employee_notifications: [
      { id: 'demo-nt-1', title: 'Leave request received', message: 'Amit Verma applied for Casual Leave.', link: '#/admin/leaves', read_at: null, created_at: daysAgo(1) },
    ],
    vacancies: [
      { id: 'v1', open_to: 'GP Rating', rank: 'GP Rating', vessel_type: 'Bulk Carrier', joining_date: addDays(today, 30), vacancy_code: 'RPSL-VAC-000001', job_title: 'GP Rating Trainee', department: 'Deck', location: 'Mumbai', openings: 12, status: 'Open', approval_status: 'approved', qualification: 'GP Rating course', required_experience_months: 0, description: 'Entry-level deck and engine duties on managed vessels.', created_at: daysAgo(5) },
      { id: 'v2', open_to: 'VLC', rank: 'Motorman', vessel_type: 'Oil Tanker', joining_date: addDays(today, 45), vacancy_code: 'RPSL-VAC-000002', job_title: 'Engine Rating', department: 'Engine', location: 'Kochi', openings: 6, status: 'Open', approval_status: 'approved', qualification: 'GP Rating with engine watch', required_experience_months: 12, description: 'Engine room watchkeeping and maintenance.', created_at: daysAgo(9) },
      { id: 'v3', open_to: 'Open CDC', rank: 'Able Seaman', vessel_type: 'Container', joining_date: addDays(today, 21), vacancy_code: 'RPSL-VAC-000003', job_title: 'Able Seaman', department: 'Deck', location: 'Goa', openings: 4, status: 'Open', approval_status: 'approved', qualification: 'AB COP', required_experience_months: 18, description: 'Deck operations, mooring and watchkeeping.', created_at: daysAgo(14) },
      { id: 'v4', vacancy_code: 'RPSL-VAC-000004', job_title: 'Deck Cadet', department: 'Deck', location: 'Chennai', openings: 3, status: 'Draft', approval_status: 'pending_approval', qualification: 'Diploma in Nautical Science', required_documents: ['Passport', 'Educational Certificate'], description: 'Cadet training berth on a bulk carrier.', created_at: daysAgo(1) },
      { id: 'v5', vacancy_code: 'RPSL-VAC-000005', job_title: 'Ship Cook', department: 'Support', location: 'Mumbai', openings: 2, status: 'Draft', approval_status: 'changes_requested', admin_remarks: 'Add the salary range.', qualification: 'Ship cook certificate', created_at: daysAgo(2) },
    ],
    candidates: candidates.map(([id, name, category, city], index) => ({
      id, profile_id: `demo-user-${id}`, candidate_code: `RPSL-00000${index + 1}`, full_name: name, email: email(name),
      mobile: `+91 90000 0001${index}`, category, city, state: '', qualification: 'GP Rating course', experience_months: index * 4,
      skills: ['Deck work', 'Safety'], created_at: daysAgo(index + 2),
    })),
    applications: candidates.map(([id, , , , status, vacancy], index) => ({
      id: `demo-app-${id}`, candidate_id: id, vacancy_id: vacancy, status, applied_at: daysAgo(index + 1), updated_at: daysAgo(index), internal_remarks: null,
    })),
    candidate_documents: [
      { id: 'demo-doc-1', candidate_id: 'c1', category: 'Passport', file_name: 'passport.pdf', storage_path: 'demo/passport.pdf', mime_type: 'application/pdf', verification_status: 'Verified', expiry_date: addDays(today, 60), uploaded_at: daysAgo(6), created_at: daysAgo(6) },
      { id: 'demo-doc-2', candidate_id: 'c1', category: 'Educational Certificate', file_name: 'certificate.pdf', storage_path: 'demo/certificate.pdf', mime_type: 'application/pdf', verification_status: 'Pending', uploaded_at: daysAgo(4), created_at: daysAgo(4) },
    ],
    candidate_cvs: [{ id: 'demo-cv-1', candidate_id: 'c2', file_name: 'rohan-cv.pdf', storage_path: 'demo/cv.pdf', uploaded_at: daysAgo(3), created_at: daysAgo(3) }],
    candidate_photos: [],
    seafarer_details: [{ id: 'demo-sf-1', candidate_id: 'c1', rank: 'GP Rating', indos_number: 'DEMO-INDOS-001', cdc_number: 'DEMO-CDC-001', last_vessel: 'MV Sample Star', last_vessel_type: 'Bulk Carrier', last_sign_off: addDays(today, -90), available_from: addDays(today, 15), kin_name: 'Sample Relative', kin_relation: 'Parent', kin_phone: '+91 90000 00099' }],
    staff_permissions: [{ profile_id: 'demo-user-e4', recruitment: true, documents: false }, { profile_id: 'demo-user-e6', recruitment: false, documents: true }],
    notifications: [{ id: 'demo-rn-2', profile_id: CANDIDATE_USER, title: 'Application update', message: 'Your application is now: Under Review.', created_at: daysAgo(1) }, { id: 'demo-rn-1', profile_id: ADMIN_USER, title: 'New application', message: 'Rohan Deshmukh applied for Engine Rating.', created_at: daysAgo(1) }],
    activity_logs: [{ id: 'demo-log-1', action: 'application_created', record_type: 'application', record_id: 'demo-app-c2', details: {}, created_at: daysAgo(1) }],
  }
}
