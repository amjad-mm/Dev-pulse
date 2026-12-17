import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(status: number, payload: Record<string, unknown>) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
}

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }
    if (req.method !== "POST") {
        return json(405, { error: "Method not allowed" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
        return json(500, { error: "Missing Supabase environment secrets" });
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
        return json(401, { error: "Missing authorization header" });
    }

    let body: { otp?: string } = {};
    try {
        body = (await req.json()) as { otp?: string };
    } catch {
        return json(400, { error: "Invalid JSON payload" });
    }

    const otp = String(body.otp ?? "").trim();
    if (!/^\d{6}$/.test(otp)) {
        return json(400, { error: "Enter the 6-digit verification code." });
    }

    const clientOptions = {
        auth: { persistSession: false, autoRefreshToken: false },
    };

    // 1. Identify caller from their active session JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        ...clientOptions,
        global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user || !userData.user.email) {
        return json(401, { error: "Invalid or expired session." });
    }
    const caller = userData.user;

    // 2. Verify the single-use 6-digit OTP sent via signInWithOtp({ shouldCreateUser: false })
    const verifyClient = createClient(supabaseUrl, supabaseAnonKey, clientOptions);
    const { data: otpData, error: otpErr } = await verifyClient.auth.verifyOtp({
        email: caller.email,
        token: otp,
        type: "email",
    });

    if (otpErr || !otpData.user) {
        return json(400, { error: "Invalid or expired verification code." });
    }
    if (otpData.user.id !== caller.id) {
        return json(403, { error: "Verification code does not match this account." });
    }

    // 3. Privileged deletion (Storage cleanup + auth.users hard delete)
    const adminClient = createClient(supabaseUrl, serviceRoleKey, clientOptions);

    const bucketsToClean = ["resumes", "avatars"];
    for (const bucket of bucketsToClean) {
        try {
            const { data: files } = await adminClient.storage.from(bucket).list(caller.id, { limit: 100 });
            if (files && files.length > 0) {
                const paths = files
                    .filter((entry) => entry.id !== null && entry.name)
                    .map((entry) => `${caller.id}/${entry.name}`);
                if (paths.length > 0) {
                    await adminClient.storage.from(bucket).remove(paths);
                }
            }
        } catch {
            // Skip non-existent buckets without blocking account deletion
        }
    }

    // Deletes row in auth.users and cascades profiles + all child tables cleanly
    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(caller.id);
    if (deleteErr) {
        return json(500, { error: deleteErr.message || "Failed to delete account." });
    }

    return json(200, { ok: true, deletedUserId: caller.id });
});