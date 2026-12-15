export const SQL_LIMITS = {
  queryChars: 10_000,
  /** Conservative UTF-8 ceiling for user SQL, enforced before parsing. */
  queryBytes: 16_384,
  requestBytes: 262_144,
  schemaBytes: 20_000,
  seedBytes: 100_000,
  maxRows: 1_000,
  fetchChunk: 250,
  maxColumns: 50,
  maxCellChars: 10_000,
  maxSerializedBytes: 1_048_576,
  timeoutMs: 10_000,
  statementTimeoutMs: 3_000,
  /** Best-effort only; the client-side worker deadline is authoritative. */
  lockTimeoutMs: 1_000,
  maxErrorChars: 500,
  workMem: '2MB',
  maxCteCount: 2,
  maxAstNodes: 400,
  maxBaseRefs: 3,
  maxRefsPerBlock: 2,
  maxJoinsPerBlock: 1,
  maxSubqueryDepth: 2,
} as const;

export function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}
