import { describe, expect, it } from 'vitest';
import { SQL_LIMITS, byteLength } from '../lib/sql/limits';
import { validateSql } from '../lib/sql/sql-validate';
import { parseSandboxRequest, parseSandboxResponse } from '../lib/sql/protocol';
import { buildSqlFixture, resolveSqlFixture } from '../lib/sql/fixtures';
import { runSqlSandbox } from '../lib/sql/sandbox-runner';
import { runSandboxAttempt } from '../lib/sql/sandbox-protocol';
import type { SandboxWorkerLike } from '../lib/sql/sandbox-protocol';

const TOP_EARNERS_QUERY = `WITH ranked AS (
  SELECT batch_code, student_name, xp,
         DENSE_RANK() OVER (PARTITION BY batch_code ORDER BY xp DESC) AS rnk
  FROM student_scores
)
SELECT batch_code, student_name, xp
FROM ranked
WHERE rnk <= 3
ORDER BY batch_code, xp DESC, student_name;`;

const COHORT_REVENUE_QUERY = `SELECT c.cohort_name,
       SUM(p.amount) AS total_amount
FROM cohorts c
JOIN payments p ON p.cohort_id = c.id
GROUP BY c.cohort_name
ORDER BY total_amount DESC, cohort_name;`;

function createWorker(): {
  worker: SandboxWorkerLike;
  posted: unknown[];
  terminated: () => boolean;
} {
  let wasTerminated = false;
  const posted: unknown[] = [];
  const worker: SandboxWorkerLike = {
    postMessage: (message) => {
      posted.push(message);
    },
    terminate: () => {
      wasTerminated = true;
    },
    onmessage: null,
    onerror: null,
    onmessageerror: null,
  };
  return { worker, posted, terminated: () => wasTerminated };
}

describe('SQL UTF-8 byte limits', () => {
  it('accepts SQL within the byte limit', () => {
    const sql = `SELECT '${'a'.repeat(1_000)}'`;
    expect(byteLength(sql)).toBeLessThanOrEqual(SQL_LIMITS.queryBytes);
    expect(validateSql(sql).ok).toBe(true);
  });

  it('rejects SQL exceeding the byte limit', () => {
    const sql = `SELECT '${'a'.repeat(SQL_LIMITS.queryBytes)}'`;
    expect(byteLength(sql)).toBeGreaterThan(SQL_LIMITS.queryBytes);
    const result = validateSql(sql);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('bytes');
  });

  it('cannot bypass the byte limit with multi-byte characters', () => {
    const ascii = `SELECT '${'a'.repeat(8_000)}'`;
    const multiByte = `SELECT '${'é'.repeat(8_200)}'`;

    expect(byteLength(ascii)).toBeLessThanOrEqual(SQL_LIMITS.queryBytes);
    expect(byteLength(multiByte)).toBeGreaterThan(SQL_LIMITS.queryBytes);
    expect(validateSql(ascii).ok).toBe(true);

    const result = validateSql(multiByte);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('bytes');
  });
});

describe('SQL AST hardening', () => {
  it('rejects SELECT INTO', () => {
    const result = validateSql('SELECT * INTO foo FROM t');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('INTO');
  });

  it('rejects TABLESAMPLE', () => {
    const result = validateSql('SELECT * FROM t TABLESAMPLE SYSTEM (10)');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('TABLESAMPLE');
  });

  it('rejects comma-separated implicit joins', () => {
    const result = validateSql('SELECT * FROM a, b');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Comma-separated joins');
  });

  it('keeps explicit equality joins working', () => {
    expect(validateSql('SELECT a FROM t JOIN u ON t.id = u.id').ok).toBe(true);
    expect(validateSql('SELECT * FROM a JOIN b USING (id)').ok).toBe(true);
  });

  it('rejects unsupported set operations', () => {
    for (const sql of [
      'SELECT * FROM a UNION SELECT * FROM b',
      'SELECT * FROM a INTERSECT SELECT * FROM b',
      'SELECT * FROM a EXCEPT SELECT * FROM b',
    ]) {
      expect(validateSql(sql).ok).toBe(false);
    }

    expect(validateSql('SELECT * FROM a UNION ALL SELECT * FROM b').ok).toBe(true);
  });

  it('rejects multiple SQL statements', () => {
    const result = validateSql('SELECT 1; SELECT 2');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Exactly one SQL statement is required.');
  });

  it('rejects unknown or unsupported AST node types', () => {
    for (const sql of ['SELECT $1', 'SELECT DEFAULT', 'SELECT current_user']) {
      const result = validateSql(sql);
      expect(result.ok).toBe(false);
      expect(result.error).toBeDefined();
    }
  });
});

describe('SQL challenge fixture validation', () => {
  it('resolves trusted local challenge fixtures only', () => {
    const resolved = resolveSqlFixture('sql-top-earners');
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.fixture.schemaSql).toContain('student_scores');
      expect(resolved.fixture.schemaBytes).toBeLessThanOrEqual(SQL_LIMITS.schemaBytes);
    }

    expect(resolveSqlFixture('unknown-challenge').ok).toBe(false);
    expect(resolveSqlFixture('ch-sql').ok).toBe(false);
    expect(resolveSqlFixture(42).ok).toBe(false);
  });

  it('rejects unexpected fixture payload shapes', () => {
    expect(buildSqlFixture(null).ok).toBe(false);
    expect(
      buildSqlFixture({
        id: 'sql-top-earners',
        category: 'coding',
        schemaSql: 'SELECT 1',
        seedSql: '',
      }).ok,
    ).toBe(false);
    expect(
      buildSqlFixture({
        id: 'sql-top-earners',
        category: 'sql',
        schemaSql: 1,
        seedSql: '',
      }).ok,
    ).toBe(false);
    expect(
      buildSqlFixture({
        id: 'Bad Id!',
        category: 'sql',
        schemaSql: 'SELECT 1',
        seedSql: '',
      }).ok,
    ).toBe(false);
  });

  it('rejects oversized schema and seed payloads by UTF-8 bytes', () => {
    const schema = buildSqlFixture({
      id: 'sql-top-earners',
      category: 'sql',
      schemaSql: 'x'.repeat(SQL_LIMITS.schemaBytes + 1),
      seedSql: '',
    });
    const seed = buildSqlFixture({
      id: 'sql-top-earners',
      category: 'sql',
      schemaSql: 'SELECT 1',
      seedSql: 'é'.repeat(SQL_LIMITS.seedBytes / 2 + 1),
    });

    expect(schema.ok).toBe(false);
    expect(seed.ok).toBe(false);
  });
});

describe('SQL worker request validation', () => {
  it('validates request shape directly', () => {
    expect(
      parseSandboxRequest({
        id: 1,
        challengeId: 'sql-top-earners',
        userSql: 'SELECT 1',
      }).ok,
    ).toBe(true);
    expect(parseSandboxRequest({ id: 1, userSql: 42 }).ok).toBe(false);
  });

  it('omits absent optional fields so structured clone cannot send undefined payloads', () => {
    const parsed = parseSandboxRequest({
      id: 1,
      challengeId: 'sql-top-earners',
      userSql: 'SELECT 1',
    });

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect('schemaSql' in parsed.request).toBe(false);
      expect('seedSql' in parsed.request).toBe(false);
    }
  });

  it('rejects malformed worker request messages without throwing', async () => {
    const malformed: unknown[] = [
      null,
      42,
      {},
      { id: 1, userSql: 'SELECT 1' },
      { id: 'x', schemaSql: '', seedSql: '', userSql: 'SELECT 1' },
      { id: 1, schemaSql: '', seedSql: '', userSql: 42 },
      { id: 1, challengeId: 'sql-top-earners', schemaSql: 42, userSql: 'SELECT 1' },
      { id: 1, challengeId: 'unknown', userSql: 'SELECT 1' },
      { id: 1, challengeId: 'sql-top-earners', userSql: 'SELECT 1', extra: true },
      { id: 1, challengeId: '', userSql: 'SELECT 1' },
    ];

    for (const request of malformed) {
      const response = await runSqlSandbox(request);
      expect(response.ok).toBe(false);
      if (!response.ok) expect(response.code).toBe('validation');
    }
  });

  it('rejects a fixture that does not match the trusted challenge definition', async () => {
    const response = await runSqlSandbox({
      id: 2,
      challengeId: 'sql-top-earners',
      schemaSql: 'CREATE TABLE evil (id integer);',
      seedSql: '',
      userSql: 'SELECT 1',
    });

    expect(response.ok).toBe(false);
    if (!response.ok) {
      expect(response.code).toBe('validation');
      expect(response.error).toContain('does not match');
    }
  });

  it('rejects oversized schema and seed payloads before starting PGlite', async () => {
    const schema = await runSqlSandbox({
      id: 3,
      schemaSql: 'x'.repeat(SQL_LIMITS.schemaBytes + 1),
      seedSql: '',
      userSql: 'SELECT 1',
    });
    const seed = await runSqlSandbox({
      id: 4,
      schemaSql: 'CREATE TABLE t (id integer);',
      seedSql: 'é'.repeat(SQL_LIMITS.seedBytes / 2 + 1),
      userSql: 'SELECT 1',
    });

    for (const response of [schema, seed]) {
      expect(response.ok).toBe(false);
      if (!response.ok) expect(response.code).toBe('validation');
    }
  });
});

describe('SQL worker response validation', () => {
  const id = 7;

  it('rejects malformed worker responses', () => {
    const malformed: unknown[] = [
      null,
      { id, ok: true, columns: 'x', rows: [], rowCount: 0 },
      { id, ok: true, columns: ['a'], rows: [[{}]], rowCount: 1 },
      { id, ok: true, columns: ['a'], rows: [['x']], rowCount: 2 },
      { id: id + 1, ok: true, columns: ['a'], rows: [], rowCount: 0 },
      { id, ok: false, code: 'nope', error: 'x' },
      { id, ok: false, code: 'validation' },
      { id, ok: 'yes' },
      {
        id,
        ok: true,
        columns: ['a'],
        rows: [['x'.repeat(SQL_LIMITS.maxCellChars + 1)]],
        rowCount: 1,
      },
      {
        id,
        ok: true,
        columns: Array.from({ length: SQL_LIMITS.maxColumns + 1 }, () => 'c'),
        rows: [],
        rowCount: 0,
      },
      {
        id,
        ok: true,
        columns: ['a'],
        rows: Array.from({ length: SQL_LIMITS.maxRows + 1 }, () => ['x']),
        rowCount: SQL_LIMITS.maxRows + 1,
      },
    ];

    for (const value of malformed) {
      expect(parseSandboxResponse(value, id).ok).toBe(false);
    }
  });

  it('accepts a well-formed response', () => {
    const parsed = parseSandboxResponse(
      { id, ok: true, columns: ['a'], rows: [['x'], [null]], rowCount: 2 },
      id,
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.response).toMatchObject({
        id,
        ok: true,
        columns: ['a'],
        rowCount: 2,
      });
    }
  });

  it('handles a malformed worker response without crashing the attempt', async () => {
    const fake = createWorker();
    const attempt = runSandboxAttempt(
      { id: 11, challengeId: 'sql-top-earners', userSql: 'SELECT 1' },
      fake.worker,
      { timeoutMs: 1_000 },
    );

    fake.worker.onmessage?.({
      data: { id: 11, ok: true, columns: 'bad', rows: [], rowCount: 0 },
    } as MessageEvent);

    const result = await attempt;
    expect(result.ok).toBe(false);
    expect(result.code).toBe('sandbox_error');
    expect(result.error).toContain('unreadable');
    expect(fake.terminated()).toBe(true);
  });

  it('returns a validated worker result', async () => {
    const fake = createWorker();
    const attempt = runSandboxAttempt(
      { id: 12, challengeId: 'sql-top-earners', userSql: 'SELECT 1' },
      fake.worker,
      { timeoutMs: 1_000 },
    );

    fake.worker.onmessage?.({
      data: { id: 12, ok: true, columns: ['a'], rows: [[1]], rowCount: 1 },
    } as MessageEvent);

    await expect(attempt).resolves.toEqual({
      ok: true,
      columns: ['a'],
      rows: [[1]],
      rowCount: 1,
    });
    expect(fake.terminated()).toBe(true);
  });
});

describe('SQL sandbox protocol failure handling', () => {
  it('rejects malformed requests before posting to the worker', async () => {
    const fake = createWorker();
    const result = await runSandboxAttempt(
      { id: 1, userSql: 42 },
      fake.worker,
      { timeoutMs: 1_000 },
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe('validation');
    expect(fake.posted).toHaveLength(0);
    expect(fake.terminated()).toBe(true);
  });

  it('handles structured-clone/postMessage failures', async () => {
    const fake = createWorker();
    fake.worker.postMessage = () => {
      throw new Error('DataCloneError');
    };

    const result = await runSandboxAttempt(
      { id: 13, challengeId: 'sql-top-earners', userSql: 'SELECT 1' },
      fake.worker,
      { timeoutMs: 1_000 },
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe('sandbox_error');
    expect(result.error).toContain('could not receive');
    expect(fake.terminated()).toBe(true);
  });

  it('terminates the worker on timeout and cleans up pending execution', async () => {
    const fake = createWorker();
    const result = await runSandboxAttempt(
      { id: 14, challengeId: 'sql-top-earners', userSql: 'SELECT 1' },
      fake.worker,
      { timeoutMs: 20 },
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe('timeout');
    expect(fake.terminated()).toBe(true);
    expect(fake.worker.onmessage).toBeNull();
    expect(fake.worker.onerror).toBeNull();
    expect(fake.worker.onmessageerror).toBeNull();
  });

  it('terminates the worker on cancellation', async () => {
    const fake = createWorker();
    const controller = new AbortController();
    const attempt = runSandboxAttempt(
      { id: 15, challengeId: 'sql-top-earners', userSql: 'SELECT 1' },
      fake.worker,
      { timeoutMs: 1_000, signal: controller.signal },
    );

    controller.abort();
    const result = await attempt;

    expect(result.ok).toBe(false);
    expect(result.code).toBe('sandbox_error');
    expect(result.error).toContain('cancelled');
    expect(fake.terminated()).toBe(true);
  });
});

describe('existing SQL challenge behaviour', () => {
  it.each([
    ['sql-top-earners', TOP_EARNERS_QUERY],
    ['sql-cohort-revenue', COHORT_REVENUE_QUERY],
  ])('still validates the documented %s query', (_id, sql) => {
    expect(validateSql(sql).ok).toBe(true);
  });

  it('executes a challenge through its trusted fixture id', async () => {
    const response = await runSqlSandbox({
      id: 21,
      challengeId: 'sql-top-earners',
      userSql: TOP_EARNERS_QUERY,
    });

    expect(response.ok).toBe(true);
    if (response.ok) {
      expect(response.columns).toEqual(['batch_code', 'student_name', 'xp']);
      expect(response.rowCount).toBe(7);
    }
  }, 30_000);

  it.each([
    ['insert', 'INSERT INTO t VALUES (1)'],
    ['update', 'UPDATE t SET x = 1'],
    ['delete', 'DELETE FROM t'],
    ['create table', 'CREATE TABLE x (id integer)'],
    ['drop table', 'DROP TABLE t'],
    ['system catalog table', 'SELECT * FROM pg_tables'],
  ])('still rejects %s statements', (_label, sql) => {
    expect(validateSql(sql).ok).toBe(false);
  });

  it('still rejects DML in the runner before execution', async () => {
    const response = await runSqlSandbox({
      id: 31,
      schemaSql: 'CREATE TABLE t (id integer);',
      seedSql: '',
      userSql: 'DELETE FROM t',
    });

    expect(response.ok).toBe(false);
    if (!response.ok) expect(response.code).toBe('validation');
  });
});
