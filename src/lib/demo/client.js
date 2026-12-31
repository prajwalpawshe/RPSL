// A small in-memory stand-in for the parts of supabase-js this app uses.
// Changes made while reviewing are kept until the page is reloaded.
import { addDays, monthStart, shiftMonth, summarizeMonth } from '../attendance.js'
import { ADMIN_EMPLOYEE, ADMIN_USER, CANDIDATE_USER, createTables, today } from './data.js'

const ok = (data = null, extra = {}) => ({ data, error: null, ...extra })
const fail = (message, code) => ({ data: null, error: { message, code } })
const now = () => new Date().toISOString()

export function createDemoClient(role) {
  const db = createTables()
  const userId = role === 'candidate' ? CANDIDATE_USER : ADMIN_USER
  const profile = db.profiles.find((row) => row.id === userId)
  const session = { user: { id: userId, email: profile.email, user_metadata: { full_name: profile.full_name } } }
  // The sample candidate has already verified their number.
  const mobile = role === 'candidate' && db.candidates.find((row) => row.id === 'c1')?.mobile
  if (mobile) Object.assign(session.user, { phone: mobile.replace(/\D/g, ''), phone_confirmed_at: now() })
  const uploads = new Map()
  const punches = new Map() // `${employee}|${date}` -> attendance overrides
  let counter = 0
  const newId = () => `demo-new-${++counter}`

  const find = (table, id) => db[table].find((row) => row.id === id) || null

  // Adds the related records that the app's select() strings ask for.
  const relations = {
    employee_profiles: (row) => ({ department: find('departments', row.department_id) }),
    leave_requests: (row) => ({ employee: decorate('employee_profiles', find('employee_profiles', row.employee_id)), leave_type: find('leave_types', row.leave_type_id) }),
    attendance_correction_requests: (row) => ({ employee: decorate('employee_profiles', find('employee_profiles', row.employee_id)) }),
    applications: (row) => ({ vacancy: find('vacancies', row.vacancy_id) }),
    candidates: (row) => ({ applications: db.applications.filter((item) => item.candidate_id === row.id).map((item) => decorate('applications', item)) }),
    vacancies: (row) => ({ applications: [{ count: db.applications.filter((item) => item.vacancy_id === row.id).length }] }),
    candidate_documents: (row) => ({ candidate: find('candidates', row.candidate_id) }),
    candidate_cvs: (row) => ({ candidate: find('candidates', row.candidate_id) }),
    candidate_photos: (row) => ({ candidate: find('candidates', row.candidate_id) }),
  }
  function decorate(table, row) {
    return row ? { ...row, ...relations[table]?.(row) } : null
  }

  // A signed-in employee or candidate only sees their own rows where the real
  // database would limit them.
  function visible(table, rows) {
    if (role === 'candidate' && table.startsWith('candidate_')) return rows.filter((row) => row.candidate_id === 'c1')
    return rows
  }

  function from(table) {
    const filters = []
    const sorts = []
    let limit = null
    let single = false
    let head = false
    let action = 'select'
    let payload = null

    const read = (row, path) => path.split('.').reduce((value, key) => value?.[key], row)
    const matches = (row) => filters.every((filter) => filter(row))
    const where = (column, test) => { filters.push((row) => { const value = read(row, column); return value === undefined || test(value) }); return query }

    function execute() {
      const rows = db[table] || (db[table] = [])
      if (action === 'insert') {
        const added = [].concat(payload).map((item) => ({ id: newId(), created_at: now(), updated_at: now(), ...item }))
        if (table === 'applications') {
          if (rows.some((row) => added.some((item) => row.candidate_id === item.candidate_id && row.vacancy_id === item.vacancy_id))) return fail('Already applied', '23505')
          added.forEach((item) => Object.assign(item, { status: 'New Application', applied_at: now() }))
        }
        if (table === 'candidate_documents') added.forEach((item) => Object.assign(item, { verification_status: 'Pending', uploaded_at: now() }))
        if (table === 'candidate_cvs') added.forEach((item) => Object.assign(item, { uploaded_at: now() }))
        rows.unshift(...added)
        return ok(single ? added[0] : added)
      }
      if (action === 'update') {
        const changed = rows.filter((row) => matches(decorate(table, row)))
        changed.forEach((row) => Object.assign(row, payload, { updated_at: now() }))
        return ok(changed)
      }
      if (action === 'delete') {
        db[table] = rows.filter((row) => !matches(decorate(table, row)))
        return ok()
      }
      let result = visible(table, rows).map((row) => decorate(table, row)).filter(matches)
      for (const [column, ascending] of [...sorts].reverse()) {
        result = result.sort((a, b) => String(read(a, column) ?? '').localeCompare(String(read(b, column) ?? '')) * (ascending ? 1 : -1))
      }
      const count = result.length
      if (limit !== null) result = result.slice(0, limit)
      if (head) return ok(null, { count })
      return ok(single ? result[0] || null : result, { count })
    }

    const query = {
      select(_columns, options) { head = Boolean(options?.head); return query },
      insert(value) { action = 'insert'; payload = value; return query },
      update(value) { action = 'update'; payload = value; return query },
      delete() { action = 'delete'; return query },
      eq: (column, expected) => where(column, (value) => value === expected),
      neq: (column, expected) => where(column, (value) => value !== expected),
      in: (column, list) => where(column, (value) => list.includes(value)),
      gte: (column, limitValue) => where(column, (value) => value >= limitValue),
      lte: (column, limitValue) => where(column, (value) => value <= limitValue),
      lt: (column, limitValue) => where(column, (value) => value < limitValue),
      order(column, options) { sorts.push([column, options?.ascending !== false]); return query },
      limit(value) { limit = value; return query },
      single() { single = true; return query },
      maybeSingle() { single = true; return query },
      then: (resolve, reject) => new Promise((done) => done(execute())).then(resolve, reject),
    }
    return query
  }

  // ---- Attendance ----------------------------------------------------------

  const clock = (date, time) => new Date(`${date}T${time}:00+05:30`).toISOString()
  const minutesBetween = (start, end) => Math.max(0, Math.round((new Date(end) - new Date(start)) / 60000) - db.office_settings[0].break_minutes)
  const hash = (text) => [...text].reduce((value, char) => (value * 31 + char.charCodeAt(0)) % 997, 7)

  function dayFor(employeeId, date) {
    const row = { calendar_date: date, day_status: null, in_time: null, out_time: null, working_minutes: null, leave_type_name: null, holiday_name: null, note: null }
    const override = punches.get(`${employeeId}|${date}`)
    const holiday = db.holidays.find((item) => item.holiday_date === date)
    const leave = db.leave_requests.find((item) => item.employee_id === employeeId && item.status === 'Approved' && item.start_date <= date && item.end_date >= date)
    const weeklyOff = db.office_settings[0].weekly_offs.includes(new Date(`${date}T00:00:00Z`).getUTCDay())
    const employee = find('employee_profiles', employeeId)

    if (override) return { ...row, ...override }
    if (employee && date < employee.joining_date) return row
    if (holiday) return { ...row, day_status: 'Holiday', holiday_name: holiday.name }
    if (leave) return { ...row, day_status: 'Leave', leave_type_name: find('leave_types', leave.leave_type_id)?.name }
    if (weeklyOff) return { ...row, day_status: 'Weekly Off' }
    if (date > today) return row
    if (date === today) {
      // The reviewer's own day is left open so Punch In can be tried.
      if (employeeId === ADMIN_EMPLOYEE) return row
      const inTime = clock(date, '09:25')
      return { ...row, day_status: 'Logged In', in_time: inTime }
    }
    const missing = db.attendance_records.some((item) => item.employee_id === employeeId && item.attendance_date === date && item.status === 'Missing Punch Out')
    if (missing) return { ...row, day_status: 'Missing Punch Out', in_time: clock(date, '09:28') }
    const chance = hash(`${employeeId}${date}`) % 20
    if (chance === 0) return { ...row, day_status: 'Absent' }
    const status = chance < 3 ? 'Late' : 'Present'
    const inTime = clock(date, status === 'Late' ? '10:05' : '09:22')
    const outTime = clock(date, '18:35')
    return { ...row, day_status: status, in_time: inTime, out_time: outTime, working_minutes: minutesBetween(inTime, outTime) }
  }

  function monthDays(employeeId, month) {
    const days = []
    for (let date = monthStart(month); date < shiftMonth(monthStart(month), 1); date = addDays(date, 1)) days.push(dayFor(employeeId, date))
    return days
  }

  const staff = () => db.employee_profiles.filter((row) => row.employment_status !== 'Exited').map((row) => decorate('employee_profiles', row))
  const identity = (employee) => ({ employee_id: employee.id, employee_code: employee.employee_code, full_name: employee.full_name, department_name: employee.department?.name, designation: employee.designation, employment_status: employee.employment_status })

  function decide(table, args) {
    const request = find(table, args.p_request_id)
    if (!request) return fail('Request not found.')
    Object.assign(request, { status: args.p_status, reviewer_comments: args.p_comments, reviewed_at: now() })
    return request
  }

  const functions = {
    get_my_applications: () => ok(db.applications.filter((item) => item.candidate_id === 'c1').map((item) => {
      const vacancy = find('vacancies', item.vacancy_id)
      return { application_id: item.id, job_title: vacancy?.job_title, location: vacancy?.location, status: item.status, applied_at: item.applied_at }
    })),
    update_my_candidate_profile: (args) => {
      const changes = Object.fromEntries(Object.entries(args).map(([key, value]) => [key.replace(/^p_/, ''), value]))
      Object.assign(find('candidates', 'c1'), changes)
      return ok()
    },
    get_attendance_calendar: (args) => ok(monthDays(args.p_employee_id || ADMIN_EMPLOYEE, args.p_month)),
    get_attendance_day: (args) => ok(staff().map((employee) => ({ ...identity(employee), ...dayFor(employee.id, args.p_date) }))),
    get_attendance_summary: (args) => ok(staff().map((employee) => {
      const days = monthDays(employee.id, args.p_month).filter((day) => day.calendar_date <= today)
      const summary = summarizeMonth(days)
      const count = (status) => days.filter((day) => day.day_status === status).length
      return { ...identity(employee), working_days: summary.workingDays, present_days: summary.present, late_days: summary.late, half_days: summary.halfDay, leave_days: summary.leave, absent_days: summary.absent, missing_punch_out_days: summary.missingPunchOut, holiday_days: count('Holiday'), weekly_off_days: count('Weekly Off'), total_working_minutes: summary.workedMinutes }
    })),
    current_employee_id: () => ok(ADMIN_EMPLOYEE),
    flag_missing_punch_outs: () => ok(),
    punch_in: () => {
      const time = now()
      const day = dayFor(ADMIN_EMPLOYEE, today)
      if (day?.out_time && minutesBetween(day.out_time, time) < 20) {
        punches.set(`${ADMIN_EMPLOYEE}|${today}`, { day_status: 'Logged In', in_time: day.in_time })
        return ok({ punch_in: day.in_time, status: 'Logged In' })
      }
      punches.set(`${ADMIN_EMPLOYEE}|${today}`, { day_status: 'Logged In', in_time: time })
      return ok({ punch_in: time, status: 'Logged In' })
    },
    punch_out: () => {
      const day = dayFor(ADMIN_EMPLOYEE, today)
      const time = now()
      const worked = minutesBetween(day.in_time, time)
      punches.set(`${ADMIN_EMPLOYEE}|${today}`, { ...day, day_status: 'Present', out_time: time, working_minutes: worked })
      return ok({ punch_out: time, total_working_minutes: worked })
    },
    submit_leave_request: (args) => {
      const request = { id: newId(), employee_id: ADMIN_EMPLOYEE, leave_type_id: args.p_leave_type_id, start_date: args.p_start_date, end_date: args.p_end_date, reason: args.p_reason, status: 'Pending', created_at: now() }
      db.leave_requests.unshift(request)
      return ok(request)
    },
    attach_leave_document: (args) => { Object.assign(find('leave_requests', args.p_request_id), { document_path: args.p_path }); return ok() },
    withdraw_leave_request: (args) => { Object.assign(find('leave_requests', args.p_request_id), { status: 'Withdrawn' }); return ok() },
    decide_leave_request: (args) => { const result = decide('leave_requests', args); return result.error ? result : ok() },
    submit_correction_request: (args) => {
      db.attendance_correction_requests.unshift({ id: newId(), employee_id: ADMIN_EMPLOYEE, attendance_date: args.p_attendance_date, requested_punch_in: args.p_punch_in_local && new Date(`${args.p_punch_in_local}:00+05:30`).toISOString(), requested_punch_out: args.p_punch_out_local && new Date(`${args.p_punch_out_local}:00+05:30`).toISOString(), reason: args.p_reason, status: 'Pending', created_at: now() })
      return ok()
    },
    withdraw_correction_request: (args) => { Object.assign(find('attendance_correction_requests', args.p_request_id), { status: 'Withdrawn' }); return ok() },
    decide_correction_request: (args) => { const result = decide('attendance_correction_requests', args); return result.error ? result : ok() },
    correct_attendance: (args) => {
      const toTime = (value) => (value ? new Date(`${value}:00+05:30`).toISOString() : null)
      const inTime = toTime(args.p_punch_in_local)
      const outTime = toTime(args.p_punch_out_local)
      punches.set(`${args.p_employee_id}|${args.p_attendance_date}`, { day_status: args.p_status, in_time: inTime, out_time: outTime, working_minutes: inTime && outTime ? minutesBetween(inTime, outTime) : null, note: args.p_reason })
      return ok()
    },
    mark_employee_notifications_read: (args) => {
      db.employee_notifications.filter((row) => !args.p_ids || args.p_ids.includes(row.id)).forEach((row) => { row.read_at = now() })
      return ok()
    },
    set_hr_access: (args) => { Object.assign(find('profiles', args.p_user_id), { role: args.p_role || 'employee' }); return ok() },
  }

  const off = 'This is turned off in demo mode.'

  return {
    from,
    rpc: async (name, args = {}) => (functions[name] ? functions[name](args) : fail(off)),
    auth: {
      getSession: async () => ok({ session }),
      getUser: async () => ok({ user: session.user }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithPassword: async () => fail(off),
      signUp: async () => fail(off),
      resetPasswordForEmail: async () => fail(off),
      // No SMS is sent in the demo: any 6 digits verify a new number.
      updateUser: async (changes) => (changes?.phone ? ok({ user: session.user }) : fail(off)),
      resend: async () => ok(),
      verifyOtp: async ({ phone }) => {
        Object.assign(session.user, { phone: phone.replace(/\D/g, ''), phone_confirmed_at: now() })
        return ok({ user: session.user })
      },
      signOut: async () => {
        sessionStorage.removeItem('rpsl-demo')
        window.setTimeout(() => window.location.reload(), 0)
        return ok()
      },
    },
    storage: {
      from: () => ({
        upload: async (path, file) => { uploads.set(path, file); return ok() },
        remove: async () => ok(),
        createSignedUrl: async (path) => ok({ signedUrl: URL.createObjectURL(uploads.get(path) || new Blob([`Demo mode: "${path}" is a placeholder, not a real file.`], { type: 'text/plain' })) }),
      }),
    },
    functions: {
      invoke: async (name, options) => {
        if (name === 'invite-employee' && options?.body?.action === 'status') return ok({ sms: false, whatsapp: false, canGrantHr: true })
        return { data: null, error: { message: off, context: { json: async () => ({ error: off }) } } }
      },
    },
    channel: () => {
      const channel = { on: () => channel, subscribe: () => channel }
      return channel
    },
    removeChannel: () => {},
  }
}
