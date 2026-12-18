// Supabase Edge Function: ai-byok-proxy
// Authenticated pass-through proxy for user-supplied (BYOK) AI provider keys.
// The API key is only forwarded to the selected provider for the lifetime of
// the request — it is never logged, persisted, or echoed back to the client.

import { createClient } from "npm:@supabase/supabase-js@2";

const LOCAL_DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const CLOUDFLARE_PROD_ORIGIN = "https://devpulse-web.pages.dev";
const CLOUDFLARE_PREVIEW_ORIGIN_RE =
  /^https:\/\/[a-z0-9-]+\.devpulse-web\.pages\.dev$/;

const MAX_BODY_BYTES = 64 * 1024;
const GEMINI_TIMEOUT_MS = 30_000;
const GROQ_TIMEOUT_MS = 30_000;
const NVIDIA_TIMEOUT_MS = 45_000;
const VERIFY_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_TOKENS = 1400;
const MAX_MAX_TOKENS = 4096;

type ProviderId = "gemini" | "groq" | "nvidia";
type ProxyMode = "chat" | "verify";
type ChatRole = "system" | "user" | "assistant";

interface ChatMessage {
  role: ChatRole;
  content: string;
}

const SUPPORTED_PROVIDERS: ReadonlySet<ProviderId> = new Set([
  "gemini",
  "groq",
  "nvidia",
]);

const DEFAULT_MODELS: Record<ProviderId, string> = {
  gemini: "gemini-2.5-flash",
  groq: "llama-3.3-70b-versatile",
  nvidia: "meta/llama-3.3-70b-instruct",
};

const PROVIDER_LABELS: Record<ProviderId, string> = {
  gemini: "Google Gemini",
  groq: "Groq",
  nvidia: "NVIDIA NIM",
};

const VERIFY_PING_PROMPT = "Reply with OK";

class ProxyError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ProxyError";
    this.status = status;
  }
}

/**
 * Production origins come strictly from the ALLOWED_ORIGINS env var
 * (comma-separated). Local Vite/dev ports are always allowed so localhost
 * development never fails CORS.
 */
function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const raw = Deno.env.get("ALLOWED_ORIGINS") ?? "";
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        allowed.add(parsed.origin);
      }
    } catch {
      // Ignore malformed configured origin entries.
    }
  }
  return allowed;
}

function isOriginAllowed(origin: string): boolean {
  if (LOCAL_DEV_ORIGIN_RE.test(origin)) return true;
  if (origin === CLOUDFLARE_PROD_ORIGIN) return true;
  if (CLOUDFLARE_PREVIEW_ORIGIN_RE.test(origin)) return true;
  return getAllowedOrigins().has(origin);
}

function buildCorsHeaders(
  origin: string | null,
  isAllowed: boolean,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (isAllowed && origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function normalizeProvider(raw: unknown): ProviderId | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  return SUPPORTED_PROVIDERS.has(value as ProviderId)
    ? (value as ProviderId)
    : null;
}

function normalizeMode(raw: unknown): ProxyMode | null {
  if (raw === undefined || raw === null || raw === "") return "chat";
  if (raw === "chat" || raw === "verify") return raw;
  return null;
}

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function stripReasoningTags(text: string): string {
  return text
    .replace(/<\s*think\b[^>]*>[\s\S]*?<\s*\/\s*think\s*>/gi, "")
    .replace(/<\s*\/?\s*think\b[^>]*>/gi, "")
    .trim();
}

/** Redacts the supplied API key from any upstream error text before returning it. */
function redactKey(value: string, apiKey: string): string {
  if (!apiKey) return value;
  const encoded = encodeURIComponent(apiKey);
  return value
    .split(apiKey)
    .join("[redacted]")
    .split(encoded)
    .join("[redacted]")
    .replace(/key=[^&\s"']+/gi, "key=[redacted]");
}

async function readProviderError(
  res: Response,
  apiKey: string,
  provider: ProviderId,
): Promise<string> {
  let message = "";
  try {
    const rawText = await res.text();
    if (rawText) {
      try {
        const parsed = JSON.parse(rawText) as {
          error?: { message?: unknown } | string;
          message?: unknown;
          detail?: unknown;
        };
        if (
          parsed &&
          typeof parsed.error === "object" &&
          parsed.error &&
          typeof parsed.error.message === "string"
        ) {
          message = parsed.error.message;
        } else if (typeof parsed.error === "string") {
          message = parsed.error;
        } else if (typeof parsed.message === "string") {
          message = parsed.message;
        } else if (typeof parsed.detail === "string") {
          message = parsed.detail;
        }
      } catch {
        message = rawText.slice(0, 300);
      }
    }
  } catch {
    // Ignore unreadable upstream error bodies.
  }

  const cleaned = redactKey(message.replace(/\s+/g, " ").trim(), apiKey).slice(
    0,
    240,
  );
  if (cleaned) return cleaned;
  if (res.status === 401 || res.status === 403) {
    return `Key rejected by ${PROVIDER_LABELS[provider]}. Check it and try again.`;
  }
  return `${PROVIDER_LABELS[provider]} returned HTTP ${res.status}.`;
}

interface PreparedPrompt {
  systemText: string;
  conversation: ChatMessage[];
}

function preparePrompt(body: Record<string, unknown>): PreparedPrompt {
  const systemParts: string[] = [];
  const conversation: ChatMessage[] = [];

  if (typeof body.systemPrompt === "string" && body.systemPrompt.trim()) {
    systemParts.push(body.systemPrompt.trim());
  }

  if (Array.isArray(body.messages)) {
    for (const item of body.messages.slice(0, 40)) {
      if (!item || typeof item !== "object") continue;
      const record = item as { role?: unknown; content?: unknown };
      if (typeof record.content !== "string" || !record.content.trim()) {
        continue;
      }
      const content = record.content.slice(0, 40_000);
      if (record.role === "system") {
        systemParts.push(content.trim());
        continue;
      }
      const role: ChatRole =
        record.role === "assistant" ? "assistant" : "user";
      conversation.push({ role, content });
    }
  }

  if (conversation.length === 0 && typeof body.prompt === "string") {
    if (body.prompt.trim()) {
      conversation.push({
        role: "user",
        content: body.prompt.slice(0, 40_000),
      });
    }
  }

  return {
    systemText: systemParts.join("\n\n"),
    conversation,
  };
}

async function callOpenAiCompatible(
  endpoint: string,
  apiKey: string,
  provider: ProviderId,
  model: string,
  systemText: string,
  conversation: ChatMessage[],
  temperature: number,
  maxTokens: number,
  timeoutMs: number,
  requireText: boolean,
): Promise<string> {
  const messages: ChatMessage[] = [];
  if (systemText) messages.push({ role: "system", content: systemText });
  messages.push(...conversation);

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw new ProxyError(
      timedOut
        ? `${PROVIDER_LABELS[provider]} took too long to respond.`
        : `Could not reach ${PROVIDER_LABELS[provider]}.`,
      502,
    );
  }

  if (!res.ok) {
    const message = await readProviderError(res, apiKey, provider);
    throw new ProxyError(message, 502);
  }

  let json: {
    choices?: Array<{ message?: { content?: unknown } }>;
  };
  try {
    json = (await res.json()) as typeof json;
  } catch {
    throw new ProxyError(
      `${PROVIDER_LABELS[provider]} returned an unreadable response.`,
      502,
    );
  }

  const content = json.choices?.[0]?.message?.content;
  const text =
    typeof content === "string" ? stripReasoningTags(content) : "";
  if (!text && requireText) {
    throw new ProxyError(
      `${PROVIDER_LABELS[provider]} returned an empty response.`,
      502,
    );
  }
  return text;
}

async function callGemini(
  apiKey: string,
  model: string,
  systemText: string,
  conversation: ChatMessage[],
  temperature: number,
  maxTokens: number,
  timeoutMs: number,
  requireText: boolean,
): Promise<string> {
  const contents = conversation.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
    },
  };
  if (systemText) {
    body.systemInstruction = { parts: [{ text: systemText }] };
  }

  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify(body),
      },
    );
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw new ProxyError(
      timedOut
        ? `Google Gemini took too long to respond.`
        : `Could not reach Google Gemini.`,
      502,
    );
  }

  if (!res.ok) {
    const message = await readProviderError(res, apiKey, "gemini");
    throw new ProxyError(message, 502);
  }

  let json: {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: unknown; thought?: unknown }>;
      };
    }>;
  };
  try {
    json = (await res.json()) as typeof json;
  } catch {
    throw new ProxyError("Google Gemini returned an unreadable response.", 502);
  }

  const parts = json.candidates?.[0]?.content?.parts ?? [];
  const text = stripReasoningTags(
    parts
      .filter((part) => part && part.thought !== true)
      .map((part) => (typeof part.text === "string" ? part.text : ""))
      .join(""),
  );
  if (!text && requireText) {
    throw new ProxyError("Google Gemini returned an empty response.", 502);
  }
  return text;
}

async function callProvider(
  provider: ProviderId,
  apiKey: string,
  model: string,
  systemText: string,
  conversation: ChatMessage[],
  temperature: number,
  maxTokens: number,
  timeoutMs: number,
  requireText: boolean,
): Promise<string> {
  if (provider === "gemini") {
    return await callGemini(
      apiKey,
      model,
      systemText,
      conversation,
      temperature,
      maxTokens,
      timeoutMs,
      requireText,
    );
  }
  if (provider === "groq") {
    return await callOpenAiCompatible(
      "https://api.groq.com/openai/v1/chat/completions",
      apiKey,
      "groq",
      model,
      systemText,
      conversation,
      temperature,
      maxTokens,
      timeoutMs,
      requireText,
    );
  }
  return await callOpenAiCompatible(
    "https://integrate.api.nvidia.com/v1/chat/completions",
    apiKey,
    "nvidia",
    model,
    systemText,
    conversation,
    temperature,
    maxTokens,
    timeoutMs,
    requireText,
  );
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const originAllowed = origin ? isOriginAllowed(origin) : true;
  const corsHeaders = buildCorsHeaders(origin, originAllowed);

  if (req.method === "OPTIONS") {
    return new Response("ok", {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "text/plain" },
    });
  }

  if (!originAllowed) {
    return jsonResponse(
      { ok: false, error: "Origin not allowed" },
      403,
      corsHeaders,
    );
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { ok: false, error: "Method not allowed" },
      405,
      corsHeaders,
      { Allow: "POST, OPTIONS" },
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")?.trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      { ok: false, error: "Missing Supabase environment secrets" },
      500,
      corsHeaders,
    );
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ") || !authHeader.slice(7).trim()) {
    return jsonResponse(
      { ok: false, error: "Missing authorization header" },
      401,
      corsHeaders,
    );
  }

  // Verify the caller's Supabase session JWT before touching any provider.
  try {
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } =
      await userClient.auth.getUser();
    if (userError || !userData.user) {
      return jsonResponse(
        { ok: false, error: "Invalid or expired session." },
        401,
        corsHeaders,
      );
    }
  } catch {
    return jsonResponse(
      { ok: false, error: "Invalid or expired session." },
      401,
      corsHeaders,
    );
  }

  const contentLengthHeader = Number(
    req.headers.get("content-length") ?? "0",
  );
  if (
    Number.isFinite(contentLengthHeader) &&
    contentLengthHeader > MAX_BODY_BYTES
  ) {
    return jsonResponse(
      { ok: false, error: "Request payload exceeds 64 KB limit" },
      413,
      corsHeaders,
    );
  }

  let body: Record<string, unknown>;
  try {
    const rawBody = await req.text();
    const byteLength = new TextEncoder().encode(rawBody).length;
    if (byteLength > MAX_BODY_BYTES) {
      return jsonResponse(
        { ok: false, error: "Request payload exceeds 64 KB limit" },
        413,
        corsHeaders,
      );
    }
    const parsed = JSON.parse(rawBody) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse(
        { ok: false, error: "Invalid request payload" },
        400,
        corsHeaders,
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse(
      { ok: false, error: "Invalid JSON payload" },
      400,
      corsHeaders,
    );
  }

  const provider = normalizeProvider(body.provider);
  if (!provider) {
    return jsonResponse(
      {
        ok: false,
        error: "Unsupported provider. Use gemini, groq, or nvidia.",
      },
      400,
      corsHeaders,
    );
  }

  const mode = normalizeMode(body.mode);
  if (!mode) {
    return jsonResponse(
      { ok: false, error: "Unsupported mode. Use chat or verify." },
      400,
      corsHeaders,
    );
  }

  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  if (!apiKey) {
    return jsonResponse(
      { ok: false, error: "Missing API key." },
      400,
      corsHeaders,
    );
  }
  if (apiKey.length > 8192) {
    return jsonResponse(
      { ok: false, error: "API key is too long." },
      400,
      corsHeaders,
    );
  }

  const model =
    typeof body.model === "string" && body.model.trim()
      ? body.model.trim().slice(0, 160)
      : DEFAULT_MODELS[provider];

  if (mode === "verify") {
    try {
      await callProvider(
        provider,
        apiKey,
        model,
        "",
        [{ role: "user", content: VERIFY_PING_PROMPT }],
        0,
        1,
        VERIFY_TIMEOUT_MS,
        false,
      );
      return jsonResponse({ ok: true, provider, model }, 200, corsHeaders);
    } catch (error) {
      const message =
        error instanceof ProxyError
          ? redactKey(error.message, apiKey)
          : `${PROVIDER_LABELS[provider]} key verification failed.`;
      return jsonResponse({ ok: false, error: message }, 200, corsHeaders);
    }
  }

  const prompt = preparePrompt(body);
  if (prompt.conversation.length === 0) {
    return jsonResponse(
      { ok: false, error: "Missing prompt or messages." },
      400,
      corsHeaders,
    );
  }

  const temperature = clampNumber(body.temperature, 0, 2, 0.2);
  const maxTokens = Math.round(
    clampNumber(body.maxTokens, 1, MAX_MAX_TOKENS, DEFAULT_MAX_TOKENS),
  );
  const timeoutMs =
    provider === "gemini"
      ? GEMINI_TIMEOUT_MS
      : provider === "groq"
        ? GROQ_TIMEOUT_MS
        : NVIDIA_TIMEOUT_MS;

  try {
    const text = await callProvider(
      provider,
      apiKey,
      model,
      prompt.systemText,
      prompt.conversation,
      temperature,
      maxTokens,
      timeoutMs,
      true,
    );
    return jsonResponse({ ok: true, text, provider, model }, 200, corsHeaders);
  } catch (error) {
    const message =
      error instanceof ProxyError
        ? redactKey(error.message, apiKey)
        : `${PROVIDER_LABELS[provider]} request failed.`;
    return jsonResponse({ ok: false, error: message }, 502, corsHeaders);
  }
});
