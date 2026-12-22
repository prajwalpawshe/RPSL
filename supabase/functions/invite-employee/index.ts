// Employee onboarding for HR.
//
// Actions (POST JSON, "action" field):
//   status  – which features are available to the caller: Twilio SMS /
//             WhatsApp configured, and whether the caller may grant HR access.
//   invite  – (default) sends a Supabase Auth invitation email, creates the
//             employee record, optionally grants HR access, and optionally
//             sends an SMS or WhatsApp message through Twilio.
//   message – re-sends the "you have been added" message to an employee.
//
// Only roles allowed by public.can_manage_employees() may call it; granting HR
// access additionally requires public.can_grant_hr_access(). Both checks run
// in the database with the CALLER's token.
//
// Secrets (Supabase → Edge Functions → Secrets), never in frontend code:
//   SUPABASE_SERVICE_ROLE_KEY      provided by Supabase
//   ALLOWED_ORIGINS                extra site origins, comma separated
//   TWILIO_ACCOUNT_SID             optional, enables messaging
//   TWILIO_AUTH_TOKEN              optional
//   TWILIO_SMS_FROM                sender number in E.164, or
//   TWILIO_MESSAGING_SERVICE_SID   a Messaging Service (preferred for SMS)
//   TWILIO_WHATSAPP_FROM           optional, e.g. +14155238886 (WhatsApp sender)

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const defaultOrigins = [
  "https://prajwalpawshe.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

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
const e164Pattern = /^\+[1-9]\d{7,14}$/;
// Cost guard: at most this many messages per employee per hour.
const messagesPerHour = 3;

function text(value: unknown, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normalisePhone(value: string) {
  return value.replace(/[\s\-().]/g, "");
}

// --- Twilio -------------------------------------------------------------------

type Channel = "sms" | "whatsapp";

const twilio = {
  sid: Deno.env.get("TWILIO_ACCOUNT_SID") ?? "",
  token: Deno.env.get("TWILIO_AUTH_TOKEN") ?? "",
  smsFrom: Deno.env.get("TWILIO_SMS_FROM") ?? "",
  messagingService: Deno.env.get("TWILIO_MESSAGING_SERVICE_SID") ?? "",
  whatsappFrom: (Deno.env.get("TWILIO_WHATSAPP_FROM") ?? "").replace(/^whatsapp:/, ""),
};

function channelAvailable(channel: Channel) {
  if (!twilio.sid || !twilio.token) return false;
  return channel === "sms" ? Boolean(twilio.smsFrom || twilio.messagingService) : Boolean(twilio.whatsappFrom);
}

async function sendTwilioMessage(channel: Channel, to: string, body: string) {
  const form = new URLSearchParams({ Body: body });
  if (channel === "whatsapp") {
    form.set("To", `whatsapp:${to}`);
    form.set("From", `whatsapp:${twilio.whatsappFrom}`);
  } else {
    form.set("To", to);
    if (twilio.messagingService) form.set("MessagingServiceSid", twilio.messagingService);
    else form.set("From", twilio.smsFrom);
  }
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilio.sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${twilio.sid}:${twilio.token}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Twilio error messages are safe to show HR (no credentials in them).
    throw new Error(result?.message ? `Twilio: ${result.message}` : `Twilio returned ${response.status}`);
  }
  return String(result.sid ?? "");
}

async function deliver(
  adminClient: SupabaseClient,
  options: { employeeId: string; phone: string; channel: Channel; purpose: "invitation" | "login_reminder"; body: string; actorId: string },
) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await adminClient
    .from("employee_messages")
    .select("id", { count: "exact", head: true })
    .eq("employee_id", options.employeeId)
    .gte("created_at", since);
  if ((count ?? 0) >= messagesPerHour) {
    return { sent: false, error: `Message limit reached (${messagesPerHour} per hour for each employee). Try again later.` };
  }

  let providerId = "";
  let error = "";
  try {
    providerId = await sendTwilioMessage(options.channel, options.phone, options.body);
  } catch (sendError) {
    error = sendError instanceof Error ? sendError.message : "Message could not be sent.";
    console.error("invite-employee: message failed", error);
  }
  await adminClient.from("employee_messages").insert({
    employee_id: options.employeeId,
    channel: options.channel,
    purpose: options.purpose,
    to_phone_last4: options.phone.slice(-4),
    status: error ? "failed" : "sent",
    provider_message_id: providerId || null,
    error: error || null,
    actor_id: options.actorId,
  });
  return error ? { sent: false, error } : { sent: true, channel: options.channel };
}

function welcomeMessage(name: string, email: string, portalUrl: string, isHr: boolean, purpose: "invitation" | "login_reminder") {
  const first = name.split(/\s+/)[0] || name;
  const where = isHr ? "the RPSL HR workspace" : "the RPSL employee portal";
  return purpose === "invitation"
    ? `RPSL: Hi ${first}, you have been added to ${where}. Open the invitation email sent to ${email} to set your password, then sign in at ${portalUrl}`
    : `RPSL: Hi ${first}, a reminder to sign in to ${where} at ${portalUrl} with ${email}. Use "Forgot password?" if you need a new password.`;
}

// --- Handler ------------------------------------------------------------------

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);
  const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers });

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

  // Acts as the signed-in caller: every query is subject to RLS.
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [{ data: caller }, { data: canManage, error: permissionError }] = await Promise.all([
    callerClient.auth.getUser(authorization.slice(7)),
    callerClient.rpc("can_manage_employees"),
  ]);
  if (permissionError || canManage !== true || !caller?.user) {
    return reply(403, { error: "Your account does not have permission to manage employees." });
  }
  const actorId = caller.user.id;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Invalid request body." });
  }

  const action = text(body.action, 20) || "invite";
  const { data: canGrantHr } = await callerClient.rpc("can_grant_hr_access");

  if (action === "status") {
    return reply(200, {
      sms: channelAvailable("sms"),
      whatsapp: channelAvailable("whatsapp"),
      canGrantHr: canGrantHr === true,
    });
  }

  // The portal link in messages and the invitation redirect must be our site.
  function safeSiteUrl(value: string) {
    try {
      const url = new URL(value);
      return allowedOrigins.includes(url.origin) ? url : null;
    } catch {
      return null;
    }
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const channel = text(body.channel, 10) as Channel;
  const wantsMessage = body.send_message === true || action === "message";
  if (wantsMessage && channel !== "sms" && channel !== "whatsapp") return reply(400, { error: "Choose SMS or WhatsApp." });
  if (wantsMessage && !channelAvailable(channel)) {
    return reply(400, { error: `${channel === "sms" ? "SMS" : "WhatsApp"} is not configured. Add the Twilio secrets in Supabase.` });
  }

  if (action === "message") {
    const employeeId = text(body.employee_id, 36);
    const site = safeSiteUrl(text(body.portal_url, 500));
    if (!uuidPattern.test(employeeId) || !site) return reply(400, { error: "Invalid request." });
    // Read through the caller's client so RLS confirms HR can see this employee.
    const { data: employee } = await callerClient
      .from("employee_profiles")
      .select("id,user_id,full_name,work_email,phone,employment_status")
      .eq("id", employeeId)
      .maybeSingle();
    if (!employee) return reply(404, { error: "Employee not found." });
    if (employee.employment_status !== "Active") return reply(400, { error: "Only active employees can be messaged." });
    const phone = normalisePhone(employee.phone ?? "");
    if (!e164Pattern.test(phone)) return reply(400, { error: "Add a mobile number with country code (e.g. +919876543210) first." });
    const { data: profile } = await callerClient.from("profiles").select("role").eq("id", employee.user_id).maybeSingle();
    const isHr = ["hr_manager", "hr_admin"].includes(profile?.role ?? "");
    const result = await deliver(adminClient, {
      employeeId: employee.id,
      phone,
      channel,
      purpose: "login_reminder",
      body: welcomeMessage(employee.full_name, employee.work_email, `${site.origin}${site.pathname}#/employee/${isHr ? "hr-login" : "login"}`, isHr, "login_reminder"),
      actorId,
    });
    return reply(result.sent ? 200 : 502, result.sent ? { message: result } : { error: result.error });
  }

  if (action !== "invite") return reply(400, { error: "Unknown action." });

  const email = text(body.email, 254).toLowerCase();
  const fullName = text(body.full_name, 120);
  const employeeCode = text(body.employee_code, 40);
  const phone = normalisePhone(text(body.phone, 30));
  const designation = text(body.designation, 120);
  const departmentId = text(body.department_id, 36);
  const joiningDate = text(body.joining_date, 10);
  const access = text(body.access, 10) || "employee";
  const hrRole = text(body.hr_role, 20) || "hr_manager";
  const site = safeSiteUrl(text(body.redirect_to, 500));

  if (!emailPattern.test(email)) return reply(400, { error: "Enter a valid work email." });
  if (!fullName || !employeeCode) return reply(400, { error: "Full name and employee code are required." });
  if (departmentId && !uuidPattern.test(departmentId)) return reply(400, { error: "Invalid department." });
  if (joiningDate && !datePattern.test(joiningDate)) return reply(400, { error: "Invalid joining date." });
  if (phone && !e164Pattern.test(phone)) return reply(400, { error: "Enter the mobile number with country code, e.g. +919876543210." });
  if (wantsMessage && !phone) return reply(400, { error: "A mobile number is required to send a message." });
  if (access !== "employee" && access !== "hr") return reply(400, { error: "Invalid access type." });
  if (access === "hr" && !["hr_manager", "hr_admin"].includes(hrRole)) return reply(400, { error: "Invalid HR role." });
  if (access === "hr" && canGrantHr !== true) {
    return reply(403, { error: "Only an administrator can add HR users. You can add them as an employee." });
  }

  const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: site?.toString(),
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
    // Roll back so a half-created account is not left behind. The sign-up
    // trigger created a candidate row; remove it before the user.
    await adminClient.from("candidates").delete().eq("profile_id", invited.user.id);
    await adminClient.auth.admin.deleteUser(invited.user.id);
    const duplicate = /duplicate key|unique/i.test(provisionError.message);
    return reply(duplicate ? 409 : 400, {
      error: duplicate
        ? "That employee code or work email is already used."
        : `The employee could not be created: ${provisionError.message}`,
    });
  }

  const warnings: string[] = [];
  let role = "employee";
  if (access === "hr") {
    const { data: newRole, error: roleError } = await callerClient.rpc("set_hr_access", {
      p_user_id: invited.user.id,
      p_role: hrRole,
    });
    if (roleError) warnings.push(`Added as an employee, but HR access was not granted: ${roleError.message}`);
    else role = String(newRole);
  }

  let message: Record<string, unknown> | null = null;
  if (wantsMessage && !site) warnings.push("The message was not sent because the site address is not in ALLOWED_ORIGINS.");
  if (wantsMessage && site) {
    const isHr = role !== "employee";
    message = await deliver(adminClient, {
      employeeId: employee.id,
      phone,
      channel,
      purpose: "invitation",
      body: welcomeMessage(fullName, email, `${site.origin}${site.pathname}#/employee/${isHr ? "hr-login" : "login"}`, isHr, "invitation"),
      actorId,
    });
  }

  return reply(200, { employee, role, message, warnings });
});
