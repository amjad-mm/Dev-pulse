import { SQL_LIMITS } from './limits';

export type SqlCell = string | number | boolean | null;

/**
 * Worker request.
 *
 * The application always sends the trusted `challengeId`; the worker resolves
 * the schema and seed from the local challenge catalog. `schemaSql`/`seedSql`
 * remain optional so execution-level unit tests can use a tiny ad-hoc fixture,
 * but when `challengeId` is present they must match the trusted definition.
 */
export interface SqlSandboxRequest {
  id: number;
  challengeId?: string;
  schemaSql?: string;
  seedSql?: string;
  userSql: string;
}

export type SqlSandboxErrorCode =
  | 'validation'
  | 'result_too_large'
  | 'timeout'
  | 'sandbox_error';

export type SqlSandboxResponse =
  | {
      id: number;
      ok: true;
      columns: string[];
      rows: SqlCell[][];
      rowCount: number;
    }
  | {
      id: number;
      ok: false;
      code: SqlSandboxErrorCode;
      error: string;
    };

export interface SqlSandboxResult {
  ok: boolean;
  columns: string[];
  rows: SqlCell[][];
  rowCount: number;
  error?: string;
  code?: SqlSandboxErrorCode;
}

const REQUEST_KEYS = new Set(['id', 'challengeId', 'schemaSql', 'seedSql', 'userSql']);
const SUCCESS_KEYS = new Set(['id', 'ok', 'columns', 'rows', 'rowCount']);
const FAILURE_KEYS = new Set(['id', 'ok', 'code', 'error']);

const ERROR_CODES = new Set<SqlSandboxErrorCode>([
  'validation',
  'result_too_large',
  'timeout',
  'sandbox_error',
]);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(value).every((key) => allowed.has(key));
}

function isSafeId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function safeRequestId(value: unknown): number {
  if (isRecord(value) && isSafeId(value.id)) return value.id;
  return 0;
}

export function isSqlCell(value: unknown): value is SqlCell {
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.length <= SQL_LIMITS.maxCellChars;
  return false;
}

export type ParsedSandboxRequest =
  | { ok: true; request: SqlSandboxRequest }
  | { ok: false; id: number; error: string };

/**
 * Validates an incoming worker message at runtime. The worker is a separate
 * global scope and its `message` event is `unknown`; nothing is trusted until
 * this function succeeds.
 */
export function parseSandboxRequest(value: unknown): ParsedSandboxRequest {
  const id = safeRequestId(value);

  if (!isRecord(value)) {
    return { ok: false, id, error: 'The SQL sandbox received an invalid request.' };
  }

  if (!hasOnlyKeys(value, REQUEST_KEYS)) {
    return { ok: false, id, error: 'The SQL sandbox request contained unexpected fields.' };
  }

  if (!isSafeId(value.id)) {
    return { ok: false, id, error: 'The SQL sandbox request is missing a valid identifier.' };
  }

  if (typeof value.userSql !== 'string') {
    return { ok: false, id, error: 'The SQL sandbox request is missing its query.' };
  }

  if (value.challengeId !== undefined) {
    if (typeof value.challengeId !== 'string' || value.challengeId.length === 0) {
      return { ok: false, id, error: 'Unknown SQL challenge fixture.' };
    }
  }

  if (value.schemaSql !== undefined && typeof value.schemaSql !== 'string') {
    return { ok: false, id, error: 'Invalid SQL challenge schema payload.' };
  }

  if (value.seedSql !== undefined && typeof value.seedSql !== 'string') {
    return { ok: false, id, error: 'Invalid SQL challenge seed payload.' };
  }

  const challengeId =
    typeof value.challengeId === 'string' && value.challengeId.length > 0
      ? value.challengeId
      : undefined;

  if (!challengeId && (typeof value.schemaSql !== 'string' || typeof value.seedSql !== 'string')) {
    return { ok: false, id, error: 'The SQL sandbox request is missing its fixture.' };
  }

  // Omit absent optional fields entirely: structured clone preserves keys whose
  // value is `undefined`, and the worker would correctly reject them as invalid
  // payloads on the other side of the boundary.
  const request: SqlSandboxRequest = { id, userSql: value.userSql };
  if (challengeId) request.challengeId = challengeId;
  if (typeof value.schemaSql === 'string') request.schemaSql = value.schemaSql;
  if (typeof value.seedSql === 'string') request.seedSql = value.seedSql;

  return { ok: true, request };
}

export type ParsedSandboxResponse =
  | { ok: true; response: SqlSandboxResponse }
  | { ok: false; error: string };

function invalidResponse(): ParsedSandboxResponse {
  return { ok: false, error: 'The SQL sandbox returned an unreadable response.' };
}

/**
 * Validates a worker response before the UI consumes it. A compromised or
 * buggy worker must not be able to inject malformed rows, unbounded payloads
 * or a mismatched request id into the main thread.
 */
export function parseSandboxResponse(
  value: unknown,
  expectedId: number,
): ParsedSandboxResponse {
  if (!isRecord(value)) return invalidResponse();
  if (!isSafeId(value.id) || value.id !== expectedId) return invalidResponse();
  if (typeof value.ok !== 'boolean') return invalidResponse();

  if (value.ok) {
    if (!hasOnlyKeys(value, SUCCESS_KEYS)) return invalidResponse();
    if (!Array.isArray(value.columns)) return invalidResponse();
    if (value.columns.length > SQL_LIMITS.maxColumns) return invalidResponse();
    if (!value.columns.every((column) => typeof column === 'string' && column.length > 0)) {
      return invalidResponse();
    }

    if (!Array.isArray(value.rows)) return invalidResponse();
    if (value.rows.length > SQL_LIMITS.maxRows) return invalidResponse();
    if (!isSafeId(value.rowCount) || value.rowCount !== value.rows.length) {
      return invalidResponse();
    }

    const columns = value.columns as string[];
    const rows: SqlCell[][] = [];

    for (const rawRow of value.rows) {
      if (!Array.isArray(rawRow) || rawRow.length !== columns.length) {
        return invalidResponse();
      }
      if (!rawRow.every((cell) => isSqlCell(cell))) return invalidResponse();
      rows.push(rawRow as SqlCell[]);
    }

    return {
      ok: true,
      response: {
        id: expectedId,
        ok: true,
        columns,
        rows,
        rowCount: rows.length,
      },
    };
  }

  if (!hasOnlyKeys(value, FAILURE_KEYS)) return invalidResponse();
  if (typeof value.code !== 'string' || !ERROR_CODES.has(value.code as SqlSandboxErrorCode)) {
    return invalidResponse();
  }
  if (typeof value.error !== 'string' || value.error.trim().length === 0) {
    return invalidResponse();
  }
  if (value.error.length > SQL_LIMITS.maxErrorChars) return invalidResponse();

  return {
    ok: true,
    response: {
      id: expectedId,
      ok: false,
      code: value.code as SqlSandboxErrorCode,
      error: value.error,
    },
  };
}
