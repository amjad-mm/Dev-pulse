import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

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

function readString(value: unknown): string {
    return typeof value === "string" ? value.trim() : "";
}

async function cleanUserBuckets(
    adminClient: SupabaseClient,
    userId: string,
): Promise<void> {
    const buckets = ["resumes", "avatars"];
    for (const bucket of buckets) {
        try {
            for (let offset = 0; offset < 1000; offset += 100) {
                const { data: files, error } = await adminClient.storage
                    .from(bucket)
                    .list(userId, { limit: 100, offset });
                if (error || !files || files.length === 0) break;
                const paths = files
                    .filter((entry) => entry.id !== null && entry.name)
                    .map((entry) => `${userId}/${entry.name}`);
                if (paths.length > 0) {
                    await adminClient.storage.from(bucket).remove(paths);
                }
                if (files.length < 100) break;
            }
        } catch {
            // Skip missing or inaccessible buckets without blocking deletion.
        }
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: corsHeaders });
    }
    if (req.method !== "POST") {
        return json(405, { ok: false, error: "Method not allowed" });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
        return json(500, { ok: false, error: "Missing Supabase environment secrets" });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
        return json(401, { ok: false, error: "Missing authorization header" });
    }

    let parsedBody: unknown = null;
    try {
        parsedBody = await req.json();
    } catch {
        return json(400, { ok: false, error: "Invalid JSON payload" });
    }
    if (
        typeof parsedBody !== "object" ||
        parsedBody === null ||
        Array.isArray(parsedBody)
    ) {
        return json(400, { ok: false, error: "Invalid JSON payload" });
    }

    const body = parsedBody as Record<string, unknown>;
    const requestId = readString(body.requestId);
    const targetUserId = readString(body.targetUserId);
    if (!requestId || !targetUserId) {
        return json(400, {
            ok: false,
            error: "requestId and targetUserId are required.",
        });
    }

    const clientOptions = {
        auth: { persistSession: false, autoRefreshToken: false },
    };

    // 1. Identify the caller from their active session JWT.
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        ...clientOptions,
        global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    const caller = userData?.user;
    const callerEmail = caller?.email?.trim().toLowerCase() ?? "";
    if (userErr || !caller || !callerEmail) {
        return json(401, { ok: false, error: "Invalid or expired session." });
    }

    if (targetUserId === caller.id) {
        return json(403, { ok: false, error: "You cannot delete your own account." });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, clientOptions);

    // 2. Verify an active Super Admin using the service-role whitelist check
    //    plus a direct profiles.role lookup as a fallback.
    let isSuperAdmin = false;
    const { data: whitelistCheck, error: whitelistError } = await adminClient.rpc(
        "internal_check_admin_email",
        { p_email: callerEmail },
    );
    if (!whitelistError && whitelistCheck === true) {
        isSuperAdmin = true;
    }
    if (!isSuperAdmin) {
        const { data: callerProfile } = await adminClient
            .from("profiles")
            .select("role")
            .eq("id", caller.id)
            .maybeSingle();
        if (callerProfile?.role === "super_admin") {
            isSuperAdmin = true;
        }
    }
    if (!isSuperAdmin) {
        return json(403, {
            ok: false,
            error: "Forbidden: active Super Admin access is required.",
        });
    }

    // 3. Validate the pending deletion request belongs to the target user.
    const { data: requestRow, error: requestError } = await adminClient
        .from("account_deletion_requests")
        .select("id, user_id, status, reason")
        .eq("id", requestId)
        .maybeSingle();
    if (requestError) {
        return json(500, { ok: false, error: "Unable to load the deletion request." });
    }
    if (!requestRow) {
        return json(404, { ok: false, error: "Deletion request not found." });
    }
    if (requestRow.user_id !== targetUserId) {
        return json(400, {
            ok: false,
            error: "Deletion request does not match the target user.",
        });
    }
    if (requestRow.status !== "pending") {
        return json(409, { ok: false, error: "Deletion request is not pending." });
    }

    // 4. Mark the request approved before auth.users cascades the row away.
    //    The live table may not expose resolved_at / resolved_by, so fall back
    //    to the status-only update when those columns are absent.
    const resolvedAt = new Date().toISOString();
    let hasResolvedColumns = true;
    const approvedUpdate = await adminClient
        .from("account_deletion_requests")
        .update({
            status: "approved",
            resolved_at: resolvedAt,
            resolved_by: caller.id,
        })
        .eq("id", requestId)
        .eq("status", "pending")
        .select("id");
    if (approvedUpdate.error) {
        hasResolvedColumns = false;
        const statusOnlyUpdate = await adminClient
            .from("account_deletion_requests")
            .update({ status: "approved" })
            .eq("id", requestId)
            .eq("status", "pending")
            .select("id");
        if (statusOnlyUpdate.error) {
            return json(500, {
                ok: false,
                error: "Failed to update the deletion request.",
            });
        }
        if (!statusOnlyUpdate.data || statusOnlyUpdate.data.length === 0) {
            return json(409, {
                ok: false,
                error: "Deletion request is no longer pending.",
            });
        }
    } else if (!approvedUpdate.data || approvedUpdate.data.length === 0) {
        return json(409, {
            ok: false,
            error: "Deletion request is no longer pending.",
        });
    }

    // 5. Remove Storage objects for the target user, then hard-delete the auth
    //    user (cascades profiles and child tables).
    await cleanUserBuckets(adminClient, targetUserId);

    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(targetUserId);
    if (deleteErr) {
        // Best-effort rollback so the request stays actionable for a retry.
        await adminClient
            .from("account_deletion_requests")
            .update(
                hasResolvedColumns
                    ? { status: "pending", resolved_at: null, resolved_by: null }
                    : { status: "pending" },
            )
            .eq("id", requestId);
        return json(500, {
            ok: false,
            error: deleteErr.message || "Failed to delete the user account.",
        });
    }

    // 6. Append the audited admin action.
    const reason =
        typeof requestRow.reason === "string" && requestRow.reason.trim()
            ? requestRow.reason.trim()
            : null;
    const { error: auditError } = await adminClient.from("admin_audit_logs").insert({
        admin_id: caller.id,
        admin_email: callerEmail,
        action: "deletion_request_approved",
        target_type: "account_deletion_request",
        target_id: requestId,
        metadata: {
            user_id: targetUserId,
            request_id: requestId,
            status: "approved",
            resolved_at: resolvedAt,
            resolved_by: caller.id,
            deleted: true,
            ...(reason ? { reason } : {}),
        },
    });
    if (auditError) {
        console.error("admin-delete-user audit insert failed:", auditError.message);
        return json(500, {
            ok: false,
            error: "User deleted, but the admin audit log entry could not be recorded.",
            deletedUserId: targetUserId,
        });
    }

    return json(200, { ok: true, deletedUserId: targetUserId });
});
