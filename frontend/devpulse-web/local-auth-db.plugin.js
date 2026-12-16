import { randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const DB_FILENAME = 'db.json';
const API_PREFIX = '/api/auth/';

const OTP_LENGTH = 6;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_PURPOSES = new Set(['signup', 'login']);

// Pending one-time codes, keyed by `${purpose}:${email}`. Kept in memory only:
// restarting the dev server invalidates every outstanding code.
const otpChallenges = new Map();

function otpKey(purpose, email) {
  return `${purpose}:${email}`;
}

/**
 * Creates and logs a fresh 6-digit code for the given email + purpose.
 * Returns a retry delay (seconds) when the resend cooldown is still active.
 */
function issueOtp(purpose, email) {
  const key = otpKey(purpose, email);
  const now = Date.now();
  const existing = otpChallenges.get(key);
  if (existing && now - existing.sentAt < OTP_RESEND_MS) {
    return {
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((OTP_RESEND_MS - (now - existing.sentAt)) / 1000),
      ),
    };
  }

  const code = String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
  otpChallenges.set(key, {
    code,
    expiresAt: now + OTP_TTL_MS,
    sentAt: now,
    attempts: 0,
  });

  // Local mode has no mail provider: the code is delivered through the
  // terminal running `npm run dev`.
  console.log(
    `\n[local-auth] ${purpose.toUpperCase()} OTP for ${email}: ${code} (valid for 5 minutes)\n`,
  );
  return null;
}

/**
 * Validates and consumes a pending code. Returns an error code or null.
 */
function verifyOtp(purpose, email, rawCode) {
  const key = otpKey(purpose, email);
  const challenge = otpChallenges.get(key);
  if (!challenge) return 'otp_required';
  if (Date.now() > challenge.expiresAt) {
    otpChallenges.delete(key);
    return 'otp_expired';
  }
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    otpChallenges.delete(key);
    return 'otp_too_many_attempts';
  }

  const code = typeof rawCode === 'string' ? rawCode.replace(/\s+/g, '') : '';
  if (!code) return 'otp_required';
  challenge.attempts += 1;

  const matches =
    code.length === challenge.code.length &&
    timingSafeEqual(Buffer.from(code), Buffer.from(challenge.code));

  if (!matches) {
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
      otpChallenges.delete(key);
      return 'otp_too_many_attempts';
    }
    return 'otp_invalid';
  }

  otpChallenges.delete(key);
  return null;
}

const OTP_ERROR_STATUS = {
  otp_required: 400,
  otp_invalid: 401,
  otp_expired: 410,
  otp_too_many_attempts: 429,
};

function readDb(dbPath) {
  try {
    if (!existsSync(dbPath)) return { users: [] };
    const parsed = JSON.parse(readFileSync(dbPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.users)) {
      return { users: [] };
    }
    return parsed;
  } catch {
    return { users: [] };
  }
}

function writeDb(dbPath, data) {
  mkdirSync(dirname(dbPath), { recursive: true });
  writeFileSync(dbPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function hashPassword(password, salt) {
  return scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, salt, expectedHash) {
  if (typeof salt !== 'string' || typeof expectedHash !== 'string') return false;
  try {
    const actual = Buffer.from(hashPassword(password, salt), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function publicUser(user) {
  const { password_hash: _hash, password_salt: _salt, ...safeUser } = user;
  return safeUser;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('payload_too_large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('invalid_json'));
      }
    });
    req.on('error', reject);
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function handleAuthRequest(req, res, dbPath) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const pathname = url.pathname;
  const method = (req.method ?? 'GET').toUpperCase();

  if (method === 'POST' && pathname === '/api/auth/otp/request') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: 'invalid_input' });
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const purpose = typeof body.purpose === 'string' ? body.purpose : '';
    if (!isValidEmail(email) || !OTP_PURPOSES.has(purpose)) {
      return sendJson(res, 400, { error: 'invalid_input' });
    }

    const db = readDb(dbPath);
    const exists = db.users.some(
      (user) => String(user.email ?? '').toLowerCase() === email,
    );
    if (purpose === 'signup' && exists) {
      return sendJson(res, 409, { error: 'user_already_exists' });
    }
    if (purpose === 'login' && !exists) {
      return sendJson(res, 404, { error: 'not_found' });
    }

    const throttled = issueOtp(purpose, email);
    if (throttled) {
      return sendJson(res, 429, {
        error: 'otp_rate_limited',
        retryAfterSeconds: throttled.retryAfterSeconds,
      });
    }

    return sendJson(res, 200, {
      ok: true,
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      resendInSeconds: Math.round(OTP_RESEND_MS / 1000),
    });
  }

  if (method === 'POST' && pathname === '/api/auth/signup') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: 'invalid_input' });
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';

    if (!isValidEmail(email) || fullName.length < 2) {
      return sendJson(res, 400, { error: 'invalid_input' });
    }
    if (password.length < 8) {
      return sendJson(res, 400, { error: 'weak_password' });
    }

    const db = readDb(dbPath);
    if (db.users.some((user) => String(user.email ?? '').toLowerCase() === email)) {
      return sendJson(res, 409, { error: 'user_already_exists' });
    }

    const otpError = verifyOtp('signup', email, body.otp);
    if (otpError) {
      return sendJson(res, OTP_ERROR_STATUS[otpError] ?? 400, { error: otpError });
    }

    const now = new Date().toISOString();
    const salt = randomBytes(16).toString('hex');
    const record = {
      id: randomUUID(),
      email,
      full_name: fullName,
      password_hash: hashPassword(password, salt),
      password_salt: salt,
      avatar_url: null,
      batch_code: null,
      domain: null,
      bio: '',
      skills: [],
      city: null,
      github_url: '',
      linkedin_url: '',
      leetcode_url: '',
      role: 'student',
      is_banned: false,
      total_xp: 0,
      current_streak: 0,
      last_active_date: null,
      created_at: now,
      updated_at: now,
    };

    db.users.push(record);
    writeDb(dbPath, db);
    return sendJson(res, 201, { user: publicUser(record) });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: 'invalid_input' });
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const db = readDb(dbPath);
    const user = db.users.find(
      (candidate) => String(candidate.email ?? '').toLowerCase() === email,
    );

    if (
      !user ||
      !verifyPassword(password, user.password_salt, user.password_hash)
    ) {
      return sendJson(res, 401, { error: 'invalid_credentials' });
    }
    if (user.is_banned === true) {
      return sendJson(res, 403, { error: 'user_banned' });
    }

    const otpError = verifyOtp('login', email, body.otp);
    if (otpError) {
      return sendJson(res, OTP_ERROR_STATUS[otpError] ?? 400, { error: otpError });
    }

    return sendJson(res, 200, { user: publicUser(user) });
  }

  if (method === 'GET' && pathname === '/api/auth/user') {
    const id = url.searchParams.get('id') ?? '';
    const db = readDb(dbPath);
    const user = db.users.find((candidate) => candidate.id === id);
    if (!user) {
      return sendJson(res, 404, { error: 'not_found' });
    }
    return sendJson(res, 200, { user: publicUser(user) });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'not_found' });
}

function attachMiddleware(server) {
  const dbPath = resolve(server.config.root, DB_FILENAME);
  server.middlewares.use((req, res, next) => {
    if (!req.url || !req.url.startsWith(API_PREFIX)) {
      next();
      return;
    }
    handleAuthRequest(req, res, dbPath).catch(() => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'local_auth_unavailable' });
      }
    });
  });
}

/**
 * Temporary local JSON authentication backend.
 * Used only while Supabase authentication is not wired in; reads/writes db.json.
 */
export default function localAuthDbPlugin() {
  return {
    name: 'local-auth-db',
    configureServer(server) {
      attachMiddleware(server);
    },
    configurePreviewServer(server) {
      attachMiddleware(server);
    },
  };
}
