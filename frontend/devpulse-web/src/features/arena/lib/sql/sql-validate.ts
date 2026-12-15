import { parse } from 'pgsql-ast-parser';
import { SQL_LIMITS, byteLength } from './limits';

export interface SqlValidationResult {
  ok: boolean;
  error?: string;
  sql?: string;
}

const ALLOWED_FUNCTIONS = new Set<string>([
  // aggregates
  'count',
  'sum',
  'avg',
  'min',
  'max',
  'array_agg',
  'string_agg',
  // window
  'row_number',
  'rank',
  'dense_rank',
  'percent_rank',
  'cume_dist',
  'ntile',
  'lag',
  'lead',
  'first_value',
  'last_value',
  'nth_value',
  // conditional / numeric
  'coalesce',
  'nullif',
  'greatest',
  'least',
  'abs',
  'ceil',
  'ceiling',
  'floor',
  'round',
  'trunc',
  'mod',
  'power',
  'sqrt',
  // string
  'lower',
  'upper',
  'initcap',
  'length',
  'char_length',
  'character_length',
  'trim',
  'btrim',
  'ltrim',
  'rtrim',
  'substring',
  'substr',
  'replace',
  'concat',
  'concat_ws',
  'left',
  'right',
  'position',
  'strpos',
  'split_part',
  // date
  'date_trunc',
  'date_part',
]);

const ALLOWED_CAST_TYPES = new Set<string>([
  'integer',
  'int',
  'int2',
  'int4',
  'int8',
  'smallint',
  'bigint',
  'numeric',
  'decimal',
  'real',
  'double precision',
  'text',
  'varchar',
  'character varying',
  'date',
  'timestamp',
  'timestamptz',
  'boolean',
  'bool',
]);

/**
 * Statement and expression node types that are never allowed, even if a
 * parser future version starts accepting them.
 */
const FORBIDDEN_NODE_TYPES = new Set<string>([
  'insert',
  'update',
  'delete',
  'merge',
  'truncate',
  'create table',
  'create index',
  'create view',
  'create sequence',
  'alter table',
  'alter sequence',
  'drop table',
  'drop index',
  'drop view',
  'drop sequence',
  'copy',
  'do',
  'set',
  'show',
  'reset',
  'discard',
  'vacuum',
  'analyze',
  'cluster',
  'reindex',
  'grant',
  'revoke',
  'transaction',
  'begin',
  'commit',
  'rollback',
  'declare',
  'fetch',
  'refresh materialized view',
]);

/**
 * Expression nodes the sandbox understands. Anything not in this set is
 * rejected by default, so a new parser node cannot silently reach Postgres.
 */
const ALLOWED_EXPRESSION_TYPES = new Set<string>([
  'ref',
  'integer',
  'numeric',
  'string',
  'boolean',
  'null',
  'binary',
  'unary',
  'call',
  'cast',
  'case',
  'ternary',
  'list',
  'array',
  'arrayIndex',
  'substring',
  'extract',
  'keyword',
  'INNER JOIN',
  'LEFT JOIN',
  'RIGHT JOIN',
  'FULL JOIN',
]);

const ALLOWED_KEYWORDS = new Set<string>([
  'current_date',
  'current_time',
  'current_timestamp',
  'localtime',
  'localtimestamp',
]);

const SYSTEM_RELATION_PATTERN = /^pg_/i;

interface Block {
  refs: number;
  joins: number;
}

interface Context {
  nodes: number;
  totalRefs: number;
  ctes: number;
  error: string | null;
  depth: number;
}

type Node = Record<string, unknown>;

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(ctx: Context, message: string): void {
  if (!ctx.error) ctx.error = message;
}

function qnameSchema(value: unknown): string | null {
  if (!isNode(value)) return null;
  const schema = value.schema;
  return typeof schema === 'string' ? schema.toLowerCase() : null;
}

function nameOf(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (!isNode(value)) return null;
  return typeof value.name === 'string' ? value.name : null;
}

function isSystemRelation(name: string): boolean {
  return SYSTEM_RELATION_PATTERN.test(name) || name.toLowerCase() === 'information_schema';
}

function containsEquality(node: unknown): boolean {
  if (Array.isArray(node)) return node.some((entry) => containsEquality(entry));
  if (!isNode(node)) return false;
  if (node.type === 'binary' && node.op === '=') return true;
  return Object.values(node).some((value) => containsEquality(value));
}

function nodeType(value: unknown): string {
  return isNode(value) && typeof value.type === 'string' ? value.type : '';
}

function isSetOperation(value: unknown): boolean {
  const type = nodeType(value);
  return (
    type === 'union' ||
    type === 'union all' ||
    type === 'intersect' ||
    type === 'intersect all' ||
    type === 'except' ||
    type === 'except all'
  );
}

function validateCast(node: Node, ctx: Context): void {
  const to = node.to;
  if (!isNode(to)) {
    fail(ctx, 'Unsupported cast target.');
    return;
  }
  const kind = typeof to.kind === 'string' ? to.kind : 'basic';
  const rawName = nameOf(to);
  if (!rawName) {
    fail(ctx, 'Unsupported cast target.');
    return;
  }
  if (kind === 'array') {
    fail(ctx, 'Array casts are not allowed.');
    return;
  }
  if (!ALLOWED_CAST_TYPES.has(rawName.toLowerCase())) {
    fail(ctx, `Cast to "${rawName}" is not allowed.`);
  }
}

function validateFunction(node: Node, ctx: Context): void {
  const fn = node.function;
  if (!isNode(fn)) {
    fail(ctx, 'Function call is missing a name.');
    return;
  }
  const schema = qnameSchema(fn);
  if (schema) {
    fail(ctx, 'Schema-qualified functions are not allowed.');
    return;
  }
  const name = nameOf(fn);
  if (!name) {
    fail(ctx, 'Function call is missing a name.');
    return;
  }
  if (!ALLOWED_FUNCTIONS.has(name.toLowerCase())) {
    fail(ctx, `Function "${name}" is not in the approved allowlist.`);
  }
}

function validateKeyword(node: Node, ctx: Context): void {
  const keyword = typeof node.keyword === 'string' ? node.keyword.toLowerCase() : '';
  if (!ALLOWED_KEYWORDS.has(keyword)) {
    fail(ctx, 'Unsupported SQL keyword.');
  }
}

function validateRef(node: Node, ctx: Context): void {
  const schema = qnameSchema(node.table);
  if (schema === 'pg_catalog' || schema === 'information_schema') {
    fail(ctx, 'System catalog references are not allowed.');
    return;
  }
  const relation = nameOf(node.table);
  if (relation && isSystemRelation(relation)) {
    fail(ctx, 'System catalog references are not allowed.');
  }
}

function validateJoin(join: Node, ctx: Context, block: Block, depth: number): void {
  const joinType = typeof join.type === 'string' ? join.type : '';
  if (joinType === 'CROSS JOIN') {
    fail(ctx, 'CROSS JOIN is not allowed.');
    return;
  }
  block.joins += 1;
  if (block.joins > SQL_LIMITS.maxJoinsPerBlock) {
    fail(ctx, `A SELECT block may contain at most ${SQL_LIMITS.maxJoinsPerBlock} join.`);
    return;
  }
  const using = join.using;
  const on = join.on;
  const hasUsing = Array.isArray(using) && using.length > 0;
  if (!on && !hasUsing) {
    fail(ctx, 'Joins must include an ON or USING clause.');
    return;
  }
  if (hasUsing) {
    for (const column of using as unknown[]) {
      if (!isNode(column) || typeof column.name !== 'string') {
        fail(ctx, 'Malformed USING clause.');
        return;
      }
    }
  }
  if (on && !containsEquality(on)) {
    fail(ctx, 'Joins must include at least one equality condition.');
    return;
  }
  if (on) walkValue(on, ctx, block, depth);
}

function validateTable(node: Node, ctx: Context, block: Block, depth: number): void {
  const schema = qnameSchema(node.name);
  if (schema) {
    fail(ctx, 'Schema-qualified tables are not allowed.');
    return;
  }

  const relation = nameOf(node.name);
  if (!relation) {
    fail(ctx, 'Table reference is missing a name.');
    return;
  }

  if (isSystemRelation(relation)) {
    fail(ctx, 'System catalog references are not allowed.');
    return;
  }

  if (node.into) {
    fail(ctx, 'SELECT INTO is not allowed.');
    return;
  }
  if (node.tablesample || node.sample) {
    fail(ctx, 'TABLESAMPLE is not allowed.');
    return;
  }
  if (node.lateral) {
    fail(ctx, 'LATERAL is not allowed.');
    return;
  }

  ctx.totalRefs += 1;
  block.refs += 1;
  if (ctx.totalRefs > SQL_LIMITS.maxBaseRefs) {
    fail(ctx, `Queries may reference at most ${SQL_LIMITS.maxBaseRefs} tables.`);
    return;
  }
  if (block.refs > SQL_LIMITS.maxRefsPerBlock) {
    fail(ctx, `A SELECT block may reference at most ${SQL_LIMITS.maxRefsPerBlock} tables.`);
    return;
  }

  const join = node.join;
  if (isNode(join)) validateJoin(join, ctx, block, depth);
}

function walkValue(value: unknown, ctx: Context, block: Block, depth: number): void {
  if (ctx.error) return;
  if (Array.isArray(value)) {
    for (const entry of value) walkValue(entry, ctx, block, depth);
    return;
  }
  if (!isNode(value)) return;

  ctx.nodes += 1;
  if (ctx.nodes > SQL_LIMITS.maxAstNodes) {
    fail(ctx, 'Query is too complex (AST node limit).');
    return;
  }

  const type = typeof value.type === 'string' ? value.type : null;

  if (type) {
    if (FORBIDDEN_NODE_TYPES.has(type)) {
      fail(ctx, `Statement type "${type}" is not allowed.`);
      return;
    }

    switch (type) {
      case 'select':
      case 'with':
      case 'with recursive':
      case 'union all':
      case 'values':
        visitStatement(value, ctx, depth + 1);
        return;
      case 'union':
      case 'intersect':
      case 'intersect all':
      case 'except':
      case 'except all':
        fail(ctx, 'Set operations other than UNION ALL are not allowed.');
        return;
      case 'table':
        validateTable(value, ctx, block, depth);
        return;
      case 'statement': {
        if (depth + 1 > SQL_LIMITS.maxSubqueryDepth) {
          fail(ctx, `Subqueries may nest at most ${SQL_LIMITS.maxSubqueryDepth} levels.`);
          return;
        }
        if (value.lateral) {
          fail(ctx, 'LATERAL is not allowed.');
          return;
        }
        const statement = value.statement;
        if (isNode(statement)) {
          visitStatement(statement, ctx, depth + 1);
          if (ctx.error) return;
        } else {
          fail(ctx, 'Malformed subquery.');
          return;
        }
        const join = value.join;
        if (isNode(join)) validateJoin(join, ctx, block, depth);
        return;
      }
      case 'call':
        validateFunction(value, ctx);
        if (ctx.error) return;
        break;
      case 'cast':
        validateCast(value, ctx);
        if (ctx.error) return;
        break;
      case 'binary':
        if (typeof value.opSchema === 'string' && value.opSchema.length > 0) {
          fail(ctx, 'Schema-qualified operators are not allowed.');
          return;
        }
        break;
      case 'ref':
        validateRef(value, ctx);
        if (ctx.error) return;
        break;
      case 'keyword':
        validateKeyword(value, ctx);
        if (ctx.error) return;
        break;
      case 'substring':
      case 'extract':
        break;
      case 'parameter':
        fail(ctx, 'Query parameters are not allowed.');
        return;
      case 'default':
        fail(ctx, 'DEFAULT is not allowed.');
        return;
      default:
        if (!ALLOWED_EXPRESSION_TYPES.has(type)) {
          fail(ctx, 'Unsupported SQL construct.');
          return;
        }
    }
  }

  for (const [key, child] of Object.entries(value)) {
    if (key === 'type') continue;
    walkValue(child, ctx, block, depth);
  }
}

function visitSelect(node: Node, ctx: Context, depth: number): number {
  const block: Block = { refs: 0, joins: 0 };
  if (depth > SQL_LIMITS.maxSubqueryDepth) {
    fail(ctx, `Subqueries may nest at most ${SQL_LIMITS.maxSubqueryDepth} levels.`);
    return block.refs;
  }

  if (node.for) fail(ctx, 'Row locking clauses are not allowed.');
  if (node.skip) fail(ctx, 'SKIP LOCKED / NOWAIT clauses are not allowed.');
  if (node.lateral) fail(ctx, 'LATERAL is not allowed.');
  if (node.into) fail(ctx, 'SELECT INTO is not allowed.');
  if (node.tablesample || node.sample) fail(ctx, 'TABLESAMPLE is not allowed.');
  if (node.window) fail(ctx, 'WINDOW clauses are not allowed.');
  if (ctx.error) return block.refs;

  const from = node.from;
  if (Array.isArray(from)) {
    if (from.length > SQL_LIMITS.maxRefsPerBlock) {
      fail(ctx, `A SELECT block may reference at most ${SQL_LIMITS.maxRefsPerBlock} tables.`);
      return block.refs;
    }

    for (let index = 0; index < from.length; index += 1) {
      const item = from[index];
      if (index > 0 && (!isNode(item) || !isNode(item.join))) {
        fail(ctx, 'Comma-separated joins are not allowed; use an explicit JOIN ... ON.');
        return block.refs;
      }
      walkValue(item, ctx, block, depth);
      if (ctx.error) return block.refs;
    }
  } else if (from !== undefined && from !== null) {
    fail(ctx, 'Unsupported FROM clause.');
    return block.refs;
  }

  // Walk every remaining field generically so an unhandled AST node or clause
  // is rejected by the type allowlist instead of being silently ignored.
  for (const [key, child] of Object.entries(node)) {
    if (
      key === 'type' ||
      key === 'from' ||
      key === 'for' ||
      key === 'skip' ||
      key === 'lateral' ||
      key === 'into' ||
      key === 'tablesample' ||
      key === 'sample' ||
      key === 'window'
    ) {
      continue;
    }
    walkValue(child, ctx, block, depth);
    if (ctx.error) return block.refs;
  }

  return block.refs;
}

function visitStatement(node: Node, ctx: Context, depth: number): void {
  if (ctx.error) return;
  ctx.nodes += 1;
  if (ctx.nodes > SQL_LIMITS.maxAstNodes) {
    fail(ctx, 'Query is too complex (AST node limit).');
    return;
  }

  const type = typeof node.type === 'string' ? node.type : '';

  if (type === 'select') {
    visitSelect(node, ctx, depth);
    return;
  }

  if (type === 'union all') {
    if (depth > SQL_LIMITS.maxSubqueryDepth) {
      fail(ctx, `Subqueries may nest at most ${SQL_LIMITS.maxSubqueryDepth} levels.`);
      return;
    }
    const left = node.left;
    const right = node.right;
    if (!isNode(left) || !isNode(right)) {
      fail(ctx, 'Malformed set operation.');
      return;
    }
    if (isSetOperation(left) || isSetOperation(right)) {
      fail(ctx, 'Nested set operations are not allowed.');
      return;
    }
    visitStatement(left, ctx, depth);
    visitStatement(right, ctx, depth);
    return;
  }

  if (type === 'union' || type === 'intersect' || type === 'except' || type === 'except all') {
    fail(ctx, 'Set operations other than UNION ALL are not allowed.');
    return;
  }

  if (type === 'with' || type === 'with recursive') {
    if (type === 'with recursive') {
      fail(ctx, 'Recursive CTEs are not allowed.');
      return;
    }
    const bindings = node.bind;
    if (!Array.isArray(bindings) || bindings.length === 0) {
      fail(ctx, 'A CTE must define at least one query.');
      return;
    }
    ctx.ctes += bindings.length;
    if (ctx.ctes > SQL_LIMITS.maxCteCount) {
      fail(ctx, `At most ${SQL_LIMITS.maxCteCount} CTEs are allowed.`);
      return;
    }
    for (const binding of bindings) {
      if (!isNode(binding) || !isNode(binding.statement)) {
        fail(ctx, 'Malformed CTE.');
        return;
      }
      const body = binding.statement;
      if (
        body.type === 'union' ||
        body.type === 'intersect' ||
        body.type === 'except' ||
        body.type === 'except all'
      ) {
        fail(ctx, 'Set operations other than UNION ALL are not allowed.');
        return;
      }
      if (body.type !== 'select' && body.type !== 'union all') {
        fail(ctx, 'CTEs may only contain SELECT queries.');
        return;
      }
      visitStatement(body, ctx, depth + 1);
      if (ctx.error) return;
    }
    const inner = node.in;
    if (!isNode(inner)) {
      fail(ctx, 'Malformed CTE body.');
      return;
    }
    visitStatement(inner, ctx, depth);
    return;
  }

  if (type === 'values') {
    fail(ctx, 'VALUES statements are not allowed; use SELECT.');
    return;
  }

  fail(ctx, 'Only a single SELECT query is allowed.');
}

function parseErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/kw_into|unexpected[^\n]*into/i.test(message)) {
    return 'SQL could not be parsed. SELECT INTO is not supported.';
  }
  if (/tablesample/i.test(message)) {
    return 'SQL could not be parsed. TABLESAMPLE is not supported.';
  }
  return 'SQL could not be parsed. Check the syntax and use a single SELECT statement.';
}

/**
 * Parser-based validation. The parser is a validation component, not a
 * security boundary: worker isolation and read-only transactions still apply.
 *
 * Byte limits are checked before parsing. The AST is then walked with a
 * default-deny node allowlist, so unsupported constructs cannot reach PGlite
 * just because the parser happens to understand them.
 */
export function validateSql(raw: string): SqlValidationResult {
  if (byteLength(raw) > SQL_LIMITS.queryBytes) {
    return {
      ok: false,
      error: `Query is too large. The UTF-8 limit is ${SQL_LIMITS.queryBytes.toLocaleString()} bytes.`,
    };
  }

  const sql = raw.trim();
  if (sql.length === 0) {
    return { ok: false, error: 'Enter a SQL query.' };
  }
  if (sql.length > SQL_LIMITS.queryChars) {
    return {
      ok: false,
      error: `Query is too long. The limit is ${SQL_LIMITS.queryChars.toLocaleString()} characters.`,
    };
  }
  if (sql.includes('"')) {
    return { ok: false, error: 'Quoted identifiers are not allowed.' };
  }
  if (/\bpg_catalog\b|\binformation_schema\b/i.test(sql)) {
    return { ok: false, error: 'System catalog references are not allowed.' };
  }

  let statements: unknown[];
  try {
    statements = parse(sql) as unknown[];
  } catch (error) {
    return { ok: false, error: parseErrorMessage(error) };
  }

  if (statements.length !== 1) {
    return { ok: false, error: 'Exactly one SQL statement is required.' };
  }

  const root = statements[0];
  if (!isNode(root)) {
    return { ok: false, error: 'Unsupported SQL statement.' };
  }

  const rootType = typeof root.type === 'string' ? root.type : '';
  if (rootType !== 'select' && rootType !== 'with' && rootType !== 'union all') {
    return { ok: false, error: 'Only SELECT queries are allowed.' };
  }

  const ctx: Context = {
    nodes: 0,
    totalRefs: 0,
    ctes: 0,
    error: null,
    depth: 1,
  };

  visitStatement(root, ctx, 1);

  if (ctx.error) {
    return { ok: false, error: ctx.error };
  }

  return { ok: true, sql };
}
