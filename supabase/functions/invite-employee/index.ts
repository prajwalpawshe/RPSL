// Invites a new employee: sends a Supabase Auth invitation email and creates
// the employee record. Only HR/admin roles allowed by
// public.can_manage_employees() may call it.
//
// The service-role key is used only inside this function (server side) to send
// the invitation. The employee record itself is created by calling
// provision_employee() with the CALLER's token, so the database checks the
// caller's permission a second time.

import { createClient } from "npm:@supabase/supabase-js@2";

const defaultOrigins = [
  "https://prajwalpawshe.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

// Extra production origins, comma separated, e.g. "https://www.rpsl.example".
const allowedOrigins = [
  ...defaultOrigins,
  ...(Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
];

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.includes(origin) ? origin : "",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(value: unknown, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);
  const reply = (status: number, body: Record<string, unknown>) =>
    Response.json(body, { status, headers });

  if (req.method === "OPTIONS") {
    if (!origin || !allowedOrigins.includes(origin)) return new Response("Origin not allowed", { status: 403 });
    return new Response("ok", { headers });
  }
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });

  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, { error: "Sign in as HR or an administrator." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    console.error("invite-employee: missing Supabase environment variables");
    return reply(500, { error: "Server configuration is incomplete." });
  }

  // Client acting as the signed-in caller: every query is subject to RLS.
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: canManage, error: permissionError } = await callerClient.rpc("can_manage_employees");
  if (permissionError || canManage !== true) {
    return reply(403, { error: "Your account does not have permission to add employees." });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Invalid request body." });
  }

  const email = text(body.email, 254).toLowerCase();
  const fullName = text(body.full_name, 120);
  const employeeCode = text(body.employee_code, 40);
  const phone = text(body.phone, 30);
  const designation = text(body.designation, 120);
  const departmentId = text(body.department_id, 36);
  const joiningDate = text(body.joining_date, 10);
  const redirectTo = text(body.redirect_to, 500);

  if (!emailPattern.test(email)) return reply(400, { error: "Enter a valid work email." });
  if (!fullName || !employeeCode) return reply(400, { error: "Full name and employee code are required." });
  if (departmentId && !uuidPattern.test(departmentId)) return reply(400, { error: "Invalid department." });
  if (joiningDate && !datePattern.test(joiningDate)) return reply(400, { error: "Invalid joining date." });

  // The invitation link may only point back to an allowed site.
  let safeRedirect: string | undefined;
  if (redirectTo) {
    try {
      const url = new URL(redirectTo);
      if (allowedOrigins.includes(url.origin)) safeRedirect = url.toString();
    } catch {
      // ignored: falls back to the project's Site URL
    }
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: safeRedirect,
  });

  if (inviteError || !invited?.user) {
    const message = inviteError?.message ?? "";
    if (/already|registered|exists/i.test(message)) {
      return reply(409, { error: "An account with this email already exists. Ask a super admin to link it." });
    }
    console.error("invite-employee: invitation failed", message);
    return reply(502, { error: "The invitation email could not be sent." });
  }

  const { data: employee, error: provisionError } = await callerClient.rpc("provision_employee", {
    p_user_id: invited.user.id,
    p_employee_code: employeeCode,
    p_full_name: fullName,
    p_work_email: email,
    p_phone: phone || null,
    p_department_id: departmentId || null,
    p_designation: designation || null,
    p_joining_date: joiningDate || null,
  });

  if (provisionError) {
    // Roll back the invitation so a half-created account is not left behind.
    // The sign-up trigger created a candidate row; remove it before the user.
    await adminClient.from("candidates").delete().eq("profile_id", invited.user.id);
    await adminClient.auth.admin.deleteUser(invited.user.id);
    const duplicate = /duplicate key|unique/i.test(provisionError.message);
    return reply(duplicate ? 409 : 400, {
      error: duplicate
        ? "That employee code or work email is already used."
        : `The employee could not be created: ${provisionError.message}`,
    });
  }

  return reply(200, { employee });
});
