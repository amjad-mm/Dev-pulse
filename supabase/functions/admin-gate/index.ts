import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const MAX_STRIKES = 3;

const ALLOWED_ORIGINS = new Set([
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
]);

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowOrigin =
    origin && (ALLOWED_ORIGINS.has(origin) || origin.endsWith(".pages.dev") || origin.endsWith(".vercel.app"))
      ? origin
      : "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}

function extractClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

function jsonResp(body: Record<string, unknown>, status: number, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return jsonResp({ ok: false, error: "Method not allowed" }, 405, cors);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return jsonResp({ ok: false, error: "Server configuration missing" }, 500, cors);
  }

  const adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const anonClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });

  const ip = extractClientIp(req);
  const userAgent = (req.headers.get("user-agent") ?? "unknown").slice(0, 240);

  let payload: { action?: string; email?: string; password?: string } = {};
  try {
    payload = await req.json();
  } catch {
    return jsonResp({ ok: false, error: "Invalid JSON payload" }, 400, cors);
  }

  // 1. Check existing IP lock status FIRST
  const { data: existingLock } = await adminClient
    .from("admin_ip_locks")
    .select("ip_address, failed_attempts, status")
    .eq("ip_address", ip)
    .maybeSingle();

  if (existingLock?.status === "blocked") {
    await adminClient.from("admin_access_logs").insert({
      ip_address: ip,
      attempted_email: payload.email?.trim().toLowerCase() ?? null,
      outcome: "blocked_ip",
      user_agent: userAgent,
    });
    return jsonResp(
      {
        ok: false,
        locked: true,
        attemptsRemaining: 0,
        error: "Access locked for this IP after 3 failed attempts. A Super Admin must approve access.",
      },
      423,
      cors,
    );
  }

  // 2. Mode A: Already-signed-in Super Admin entry check & audit log
  if (payload.action === "verify_session") {
    const authHeader = req.headers.get("authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return jsonResp({ ok: false, error: "No active session" }, 401, cors);

    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    const email = userData?.user?.email?.trim().toLowerCase() ?? "";
    if (userErr || !email) return jsonResp({ ok: false, error: "Invalid session" }, 401, cors);

    const { data: isWhitelisted } = await adminClient.rpc("internal_check_admin_email", { p_email: email });
    if (!isWhitelisted) {
      return jsonResp({ ok: false, error: "Not authorized as Super Admin" }, 403, cors);
    }

    await adminClient.from("admin_access_logs").insert({
      ip_address: ip,
      attempted_email: email,
      outcome: "success",
      user_agent: userAgent,
      actor_id: userData.user.id,
    });

    const { data: profile } = await adminClient
      .from("profiles")
      .select("full_name, email")
      .eq("id", userData.user.id)
      .maybeSingle();

    return jsonResp(
      {
        ok: true,
        identity: {
          user_id: userData.user.id,
          email,
          full_name: profile?.full_name || email.split("@")[0] || "Super Admin",
        },
      },
      200,
      cors,
    );
  }

  // 3. Mode B: Email + Password login with strict whitelist + 3-strike IP ban
  const email = (payload.email ?? "").trim().toLowerCase();
  const password = payload.password ?? "";
  if (!email || !password) {
    return jsonResp({ ok: false, error: "Email and password are required." }, 400, cors);
  }

  const recordStrike = async (outcome: "not_whitelisted" | "failed_password") => {
    const nextAttempts = (existingLock?.failed_attempts ?? 0) + 1;
    const nowBlocked = nextAttempts >= MAX_STRIKES;

    await adminClient.from("admin_ip_locks").upsert(
      {
        ip_address: ip,
        failed_attempts: nextAttempts,
        status: nowBlocked ? "blocked" : "watching",
        last_attempted_email: email,
        last_user_agent: userAgent,
        blocked_at: nowBlocked ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "ip_address" },
    );

    await adminClient.from("admin_access_logs").insert({
      ip_address: ip,
      attempted_email: email,
      outcome,
      user_agent: userAgent,
    });

    return {
      locked: nowBlocked,
      attemptsRemaining: Math.max(0, MAX_STRIKES - nextAttempts),
    };
  };

  // Check whitelist BEFORE auth
  const { data: isWhitelisted, error: wlErr } = await adminClient.rpc("internal_check_admin_email", { p_email: email });
  if (wlErr) return jsonResp({ ok: false, error: "Verification service error" }, 500, cors);

  if (!isWhitelisted) {
    const strike = await recordStrike("not_whitelisted");
    return jsonResp(
      {
        ok: false,
        locked: strike.locked,
        attemptsRemaining: strike.attemptsRemaining,
        error: strike.locked
          ? "IP locked after 3 unauthorized attempts. A Super Admin must approve access."
          : `Access denied. ${strike.attemptsRemaining} attempt${strike.attemptsRemaining === 1 ? "" : "s"} remaining before IP lock.`,
      },
      strike.locked ? 423 : 403,
      cors,
    );
  }

  // Verify real Supabase password
  const { data: authData, error: authErr } = await anonClient.auth.signInWithPassword({ email, password });
  if (authErr || !authData.session || !authData.user) {
    const strike = await recordStrike("failed_password");
    return jsonResp(
      {
        ok: false,
        locked: strike.locked,
        attemptsRemaining: strike.attemptsRemaining,
        error: strike.locked
          ? "IP locked after 3 failed password attempts. A Super Admin must approve access."
          : `Invalid credentials. ${strike.attemptsRemaining} attempt${strike.attemptsRemaining === 1 ? "" : "s"} remaining before IP lock.`,
      },
      strike.locked ? 423 : 401,
      cors,
    );
  }

  // Success: clear strikes on this IP & record verified admin login
  await adminClient.from("admin_ip_locks").upsert(
    {
      ip_address: ip,
      failed_attempts: 0,
      status: "watching",
      last_attempted_email: email,
      last_user_agent: userAgent,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "ip_address" },
  );

  await adminClient.from("admin_access_logs").insert({
    ip_address: ip,
    attempted_email: email,
    outcome: "success",
    user_agent: userAgent,
    actor_id: authData.user.id,
  });

  const { data: profile } = await adminClient
    .from("profiles")
    .select("full_name, email")
    .eq("id", authData.user.id)
    .maybeSingle();

  return jsonResp(
    {
      ok: true,
      session: {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
      },
      identity: {
        user_id: authData.user.id,
        email,
        full_name: profile?.full_name || email.split("@")[0] || "Super Admin",
      },
    },
    200,
    cors,
  );
});
