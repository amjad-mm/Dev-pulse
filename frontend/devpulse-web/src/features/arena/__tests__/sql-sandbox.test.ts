import { describe, expect, it } from 'vitest';
import { SQL_CHALLENGES } from '../data/fixtures/challenges';
import { SQL_LIMITS } from '../lib/sql/limits';
import { compareSqlResult } from '../lib/sql/result-compare';
import { runSqlSandbox } from '../lib/sql/sandbox-runner';

const REFERENCE_QUERIES: Record<string, string> = {
  'sql-top-earners': `WITH ranked AS (
    SELECT batch_code, student_name, xp,
           DENSE_RANK() OVER (PARTITION BY batch_code ORDER BY xp DESC) AS rnk
    FROM student_scores
  )
  SELECT batch_code, student_name, xp
  FROM ranked
  WHERE rnk <= 3
  ORDER BY batch_code, xp DESC, student_name;`,
  'sql-cohort-revenue': `SELECT c.cohort_name,
         SUM(p.amount) AS total_amount
  FROM cohorts c
  JOIN payments p ON p.cohort_id = c.id
  GROUP BY c.cohort_name
  ORDER BY total_amount DESC, cohort_name;`,
  'sql-missing-module': `SELECT s.full_name
  FROM students s
  LEFT JOIN module_completions mc
    ON mc.student_id = s.id AND mc.module_code = 'SQL Basics'
  WHERE s.track = 'Full-Stack React & .NET' AND mc.id IS NULL
  ORDER BY s.full_name;`,
  'sql-above-track-average': `WITH scored AS (
    SELECT track, student_name, score,
           AVG(score) OVER (PARTITION BY track) AS track_avg
    FROM learner_scores
  )
  SELECT track, student_name, score
  FROM scored
  WHERE score > track_avg
  ORDER BY track, score DESC, student_name;`,
};

describe('SQL sandbox reference queries', () => {
  for (const challenge of SQL_CHALLENGES) {
    it(`executes ${challenge.id} and matches the expected result`, async () => {
      const query = REFERENCE_QUERIES[challenge.id];
      expect(query).toBeDefined();
      if (!query) return;

      const response = await runSqlSandbox({
        id: 1,
        schemaSql: challenge.schemaSql,
        seedSql: challenge.seedSql,
        userSql: query,
      });

      expect(response.ok).toBe(true);
      if (!response.ok) return;

      const comparison = compareSqlResult(
        { columns: response.columns, rows: response.rows },
        challenge.expected,
      );
      expect(comparison).toMatchObject({
        columnsMatch: true,
        rowCountMatch: true,
        rowsMatch: true,
        passed: true,
      });
    }, 30_000);
  }
});

describe('SQL sandbox execution', () => {
  it('executes a simple query and returns ordered rows', async () => {
    const response = await runSqlSandbox({
      id: 2,
      schemaSql: 'CREATE TABLE t (id integer, name text);',
      seedSql: "INSERT INTO t VALUES (1, 'a'), (2, 'b');",
      userSql: 'SELECT id, name FROM t ORDER BY id',
    });

    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(response.columns).toEqual(['id', 'name']);
    expect(response.rows).toEqual([
      [1, 'a'],
      [2, 'b'],
    ]);
    expect(response.rowCount).toBe(2);
  });

  it('rejects a blocking statement before execution', async () => {
    const response = await runSqlSandbox({
      id: 3,
      schemaSql: 'CREATE TABLE t (id integer);',
      seedSql: '',
      userSql: 'DELETE FROM t',
    });

    expect(response.ok).toBe(false);
    if (response.ok) return;
    expect(response.code).toBe('validation');
  });

  it('rejects oversized payloads before starting a database', async () => {
    const schema = await runSqlSandbox({
      id: 4,
      schemaSql: 'x'.repeat(SQL_LIMITS.schemaBytes + 1),
      seedSql: '',
      userSql: 'SELECT 1',
    });
    const seed = await runSqlSandbox({
      id: 5,
      schemaSql: 'CREATE TABLE t (id integer);',
      seedSql: 'x'.repeat(SQL_LIMITS.seedBytes + 1),
      userSql: 'SELECT 1',
    });
    const query = await runSqlSandbox({
      id: 6,
      schemaSql: 'CREATE TABLE t (id integer);',
      seedSql: '',
      userSql: 'x'.repeat(SQL_LIMITS.queryChars + 1),
    });

    for (const response of [schema, seed, query]) {
      expect(response.ok).toBe(false);
      if (response.ok) continue;
      expect(response.code).toBe('validation');
    }
  });
});

describe('SQL sandbox resource limits', () => {
  it('rejects more than the maximum row count', async () => {
    const response = await runSqlSandbox({
      id: 7,
      schemaSql: 'CREATE TABLE big (id integer);',
      seedSql: 'INSERT INTO big SELECT generate_series(1, 1001);',
      userSql: 'SELECT id FROM big ORDER BY id',
    });

    expect(response.ok).toBe(false);
    if (response.ok) return;
    expect(response.code).toBe('result_too_large');
  });

  it('rejects more than the maximum column count', async () => {
    const columns = Array.from(
      { length: SQL_LIMITS.maxColumns + 1 },
      (_, index) => `c${index} integer`,
    ).join(', ');
    const response = await runSqlSandbox({
      id: 8,
      schemaSql: `CREATE TABLE wide (${columns});`,
      seedSql: 'INSERT INTO wide (c0) VALUES (1);',
      userSql: 'SELECT * FROM wide',
    });

    expect(response.ok).toBe(false);
    if (response.ok) return;
    expect(response.code).toBe('result_too_large');
    expect(response.error).toContain('columns');
  });

  it('rejects a cell over the maximum character length', async () => {
    const response = await runSqlSandbox({
      id: 9,
      schemaSql: 'CREATE TABLE bigcell (v text);',
      seedSql: `INSERT INTO bigcell VALUES (repeat('a', ${SQL_LIMITS.maxCellChars + 1}));`,
      userSql: 'SELECT v FROM bigcell',
    });

    expect(response.ok).toBe(false);
    if (response.ok) return;
    expect(response.code).toBe('result_too_large');
    expect(response.error).toContain('cell limit');
  });

  it.skip('terminates a query that exceeds the wall-clock deadline', async () => {
    // The hard 10s deadline is enforced by sandbox-client.ts with a real
    // Worker. It is verified manually in the browser; reproducing it here
    // would add a 10-second wall-clock dependency to the unit suite.
  });
});
