import { describe, expect, it } from 'vitest';
import { SQL_LIMITS } from '../lib/sql/limits';
import { validateSql } from '../lib/sql/sql-validate';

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

describe('validateSql allowed queries', () => {
  it.each([
    ['simple select', 'SELECT * FROM t'],
    ['aggregate', 'SELECT count(*) FROM t'],
    ['equality join', 'SELECT a FROM t JOIN u ON t.id = u.id'],
    ['using join', 'SELECT * FROM a JOIN b USING (id)'],
    ['CTE', 'WITH x AS (SELECT * FROM t) SELECT * FROM x'],
    ['union all', 'SELECT * FROM t UNION ALL SELECT * FROM u'],
    ['cast', 'SELECT CAST(id AS text) FROM t'],
    ['allowlisted function', 'SELECT lower(name) FROM t'],
    ['limit', 'SELECT * FROM t LIMIT 1'],
    ['challenge window query', TOP_EARNERS_QUERY],
    ['challenge join query', COHORT_REVENUE_QUERY],
  ])('accepts %s', (_label, sql) => {
    const result = validateSql(sql);
    expect(result.ok).toBe(true);
    expect(result.sql).toBeDefined();
  });

  it('rejects an implicit comma join of two tables', () => {
    // P3 hardening: implicit joins are rejected; explicit JOIN ... ON is required.
    const result = validateSql('SELECT * FROM a, b');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Comma-separated joins');
  });
});

describe('validateSql basic rejections', () => {
  it('rejects an empty query', () => {
    expect(validateSql('')).toEqual({ ok: false, error: 'Enter a SQL query.' });
    expect(validateSql('   ')).toEqual({ ok: false, error: 'Enter a SQL query.' });
  });

  it('rejects a query over the character limit', () => {
    const result = validateSql('x'.repeat(SQL_LIMITS.queryChars + 1));
    expect(result.ok).toBe(false);
    expect(result.error).toContain('too long');
  });

  it('rejects quoted identifiers', () => {
    const result = validateSql('SELECT "a" FROM t');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Quoted identifiers are not allowed.');
  });

  it('rejects system catalog references', () => {
    const catalog = validateSql('SELECT * FROM pg_catalog.pg_tables');
    const informationSchema = validateSql('SELECT * FROM information_schema.tables');
    expect(catalog.ok).toBe(false);
    expect(catalog.error).toBe('System catalog references are not allowed.');
    expect(informationSchema.ok).toBe(false);
    expect(informationSchema.error).toBe('System catalog references are not allowed.');
  });

  it('rejects multiple statements', () => {
    const result = validateSql('SELECT * FROM t; SELECT * FROM u');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Exactly one SQL statement is required.');
  });

  it('rejects unparseable SQL', () => {
    const result = validateSql('SELECT FROM WHERE');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('SQL could not be parsed');
  });
});

describe('validateSql statement type rejections', () => {
  it.each([
    ['insert', 'INSERT INTO t VALUES (1)'],
    ['update', 'UPDATE t SET a = 1'],
    ['delete', 'DELETE FROM t'],
    ['create table', 'CREATE TABLE x (id integer)'],
    ['drop table', 'DROP TABLE t'],
    ['values', 'VALUES (1)'],
  ])('rejects %s statements', (_label, sql) => {
    const result = validateSql(sql);
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Only SELECT queries are allowed.');
  });

  it('rejects a union without ALL', () => {
    const result = validateSql('SELECT * FROM a UNION SELECT * FROM b');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Only SELECT queries are allowed.');
  });

  it('rejects FOR UPDATE row locking', () => {
    const result = validateSql('SELECT * FROM t FOR UPDATE');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Row locking clauses are not allowed.');
  });

  it('rejects INTO and TABLESAMPLE through the parser', () => {
    const into = validateSql('SELECT * INTO foo FROM t');
    const tablesample = validateSql('SELECT * FROM t TABLESAMPLE SYSTEM (10)');
    expect(into.ok).toBe(false);
    expect(tablesample.ok).toBe(false);
    expect(into.error).toContain('SQL could not be parsed');
    expect(tablesample.error).toContain('SQL could not be parsed');
  });
});

describe('validateSql function and identifier rejections', () => {
  it('rejects a function outside the allowlist', () => {
    const result = validateSql('SELECT pg_sleep(1)');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('pg_sleep');
    expect(result.error).toContain('allowlist');
  });

  it('rejects schema-qualified functions', () => {
    const result = validateSql('SELECT public.foo()');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Schema-qualified functions are not allowed.');
  });

  it('rejects schema-qualified tables', () => {
    const result = validateSql('SELECT * FROM public.t');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Schema-qualified tables are not allowed.');
  });
});

describe('validateSql join rejections', () => {
  it('rejects CROSS JOIN', () => {
    const result = validateSql('SELECT * FROM a CROSS JOIN b');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('CROSS JOIN is not allowed.');
  });

  it('rejects a join without ON or USING', () => {
    const result = validateSql('SELECT * FROM a JOIN b');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Joins must include an ON or USING clause.');
  });

  it('rejects a join without an equality condition', () => {
    const result = validateSql('SELECT * FROM a JOIN b ON a.x > b.x');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Joins must include at least one equality condition.');
  });
});

describe('validateSql complexity limits', () => {
  it('rejects a third table in one block', () => {
    const result = validateSql('SELECT * FROM a, b, c');
    expect(result.ok).toBe(false);
    expect(result.error).toBe('A SELECT block may reference at most 2 tables.');
  });

  it('rejects more than two CTEs', () => {
    const result = validateSql(
      'WITH a AS (SELECT * FROM t), b AS (SELECT * FROM t), c AS (SELECT * FROM t) SELECT * FROM a',
    );
    expect(result.ok).toBe(false);
    expect(result.error).toContain('At most 2 CTEs are allowed.');
  });

  it('rejects recursive CTEs through the parser', () => {
    const result = validateSql('WITH RECURSIVE x AS (SELECT * FROM t) SELECT * FROM x');
    expect(result.ok).toBe(false);
    expect(result.error).toContain('SQL could not be parsed');
  });

  it('rejects a query over the AST node limit', () => {
    const sql = `SELECT ${Array.from({ length: 250 }, () => '1').join(', ')}`;
    const result = validateSql(sql);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('AST node limit');
  });
});
