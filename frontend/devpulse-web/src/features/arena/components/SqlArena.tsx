import React, { useCallback, useMemo, useState } from 'react';
import type { SqlChallengeDefinition } from '../types/arena';
import { useArena } from '../store/arena-store';
import { useSubmissionGuard } from '../hooks/useSubmissionGuard';
import { useAnswerEditorProtection } from '../hooks/useAnswerEditorProtection';
import { challengesByCategory } from '../data/fixtures/challenges';
import { executeSqlSandbox } from '../lib/sql/sandbox-client';
import type { SqlSandboxResult } from '../lib/sql/protocol';
import { SQL_LIMITS, byteLength } from '../lib/sql/limits';
import {
  ChallengeCatalogCard,
  DifficultyBadge,
  FOCUS_RING,
  FOCUS_RING_DARK,
  LocalPreviewNotice,
  Panel,
  Pill,
  PrimaryButton,
  WorkspaceHeader,
} from './ui';

const SQL_CHALLENGES = challengesByCategory('sql') as SqlChallengeDefinition[];

export const SqlArena: React.FC<{
  activeChallengeId: string | null;
  onOpenChallenge: (challengeId: string) => void;
  onCloseChallenge: () => void;
}> = ({ activeChallengeId, onOpenChallenge, onCloseChallenge }) => {
  const { snapshot } = useArena();
  const active = useMemo(
    () =>
      activeChallengeId
        ? SQL_CHALLENGES.find((challenge) => challenge.id === activeChallengeId) ?? null
        : null,
    [activeChallengeId],
  );

  if (active && snapshot) {
    return (
      <SqlWorkspace
        key={active.id}
        challenge={active}
        solved={snapshot.solvedChallengeIds.includes(active.id)}
        onBack={onCloseChallenge}
      />
    );
  }

  const solvedIds = snapshot?.solvedChallengeIds ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="min-w-0">
        <h1 className="font-headline-lg text-primary-text">SQL Blitz</h1>
        <p className="mt-1 max-w-2xl font-body-sm text-secondary-text">
          Each attempt runs in a dedicated worker with a real Postgres engine, read-only.
        </p>
      </div>

      <LocalPreviewNotice />

      <Panel className="flex min-w-0 flex-col gap-3 bg-light-surface-subtle">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mint text-on-mint"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[18px]">verified_user</span>
          </span>
          <h2 className="font-title-md text-primary-text">Sandbox guarantees</h2>
        </div>
        <ul className="grid grid-cols-1 gap-2 font-body-sm text-secondary-text lg:grid-cols-2">
          <li className="flex items-start gap-2">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-on-mint" aria-hidden="true">
              check
            </span>
            <span className="min-w-0 break-words">
              Parsed and AST-checked before execution; one SELECT only, with explicit joins.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-on-mint" aria-hidden="true">
              check
            </span>
            <span className="min-w-0 break-words">
              UTF-8 queries are capped at {SQL_LIMITS.queryBytes.toLocaleString()} bytes before
              parsing, so multi-byte text cannot bypass the limit.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-on-mint" aria-hidden="true">
              check
            </span>
            <span className="min-w-0 break-words">
              DDL, DML, transaction control, system catalogs, set operations other than UNION ALL,
              and unknown constructs are rejected.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-on-mint" aria-hidden="true">
              check
            </span>
            <span className="min-w-0 break-words">
              Read-only transaction, with a best-effort 3s statement timeout.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-on-mint" aria-hidden="true">
              check
            </span>
            <span className="min-w-0 break-words">
              Cursor fetch chunks bound rows returned to the app at {SQL_LIMITS.maxRows}.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-on-mint" aria-hidden="true">
              check
            </span>
            <span className="min-w-0 break-words">
              The worker is terminated at the hard {SQL_LIMITS.timeoutMs / 1000}s deadline; no
              main-thread fallback.
            </span>
          </li>
          <li className="flex items-start gap-2 lg:col-span-2">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-on-mint" aria-hidden="true">
              check
            </span>
            <span className="min-w-0 break-words">
              Cursor chunking bounds rows returned to the app. It is not a claim of complete
              protection against executor memory exhaustion.
            </span>
          </li>
        </ul>
      </Panel>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {SQL_CHALLENGES.map((challenge) => {
          const solved = solvedIds.includes(challenge.id);
          return (
            <ChallengeCatalogCard
              key={challenge.id}
              badgeLabel="SQL Blitz"
              badgeTone="lavender"
              solved={solved}
              xp={challenge.xp}
              title={challenge.title}
              description={challenge.description}
              difficulty={challenge.difficulty}
              duration={challenge.duration}
              actionLabel={solved ? 'Review query' : 'Open challenge'}
              onOpen={() => onOpenChallenge(challenge.id)}
            />
          );
        })}
      </div>
    </div>
  );
};

const CODE_BY_ERROR: Record<string, string> = {
  validation: 'Validation',
  timeout: 'Timed out',
  result_too_large: 'Result too large',
  sandbox_error: 'Sandbox error',
};

const SqlWorkspace: React.FC<{
  challenge: SqlChallengeDefinition;
  solved: boolean;
  onBack: () => void;
}> = ({ challenge, solved, onBack }) => {
  const { submitSql } = useArena();
  const [query, setQuery] = useState(challenge.starterCode);
  const [result, setResult] = useState<SqlSandboxResult | null>(null);
  const [lastRunQuery, setLastRunQuery] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const guard = useSubmissionGuard();
  const submitting = guard.submitting;
  const coolingDown = guard.coolingDown;
  const [outcome, setOutcome] = useState<{
    passed: boolean;
    xpAwarded: number;
    alreadyClaimed: boolean;
    checks: Array<{ label: string; passed: boolean; detail?: string }>;
  } | null>(null);
  const [showSchema, setShowSchema] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleBlockedInput = useCallback((message: string) => {
    setNotice(message);
  }, []);
  const editorProtection = useAnswerEditorProtection(handleBlockedInput);

  const runQuery = async (): Promise<SqlSandboxResult | null> => {
    setRunning(true);
    setError(null);
    setOutcome(null);
    setNotice(null);
    try {
      const sandboxResult = await executeSqlSandbox({
        challengeId: challenge.id,
        userSql: query,
      });
      setResult(sandboxResult);
      setLastRunQuery(query);
      return sandboxResult;
    } catch {
      const failed: SqlSandboxResult = {
        ok: false,
        columns: [],
        rows: [],
        rowCount: 0,
        code: 'sandbox_error',
        error: 'The SQL sandbox could not be reached on this device.',
      };
      setResult(failed);
      setLastRunQuery(query);
      return failed;
    } finally {
      setRunning(false);
    }
  };

  const submit = async () => {
    const started = guard.begin();
    if (!started.allowed) {
      setNotice(started.message);
      return;
    }
    setError(null);
    setNotice(null);
    try {
      let sandboxResult = result;
      if (!sandboxResult || lastRunQuery !== query) {
        sandboxResult = await runQuery();
      }
      if (!sandboxResult) {
        guard.fail();
        return;
      }
      const submission = await submitSql({
        challengeId: challenge.id,
        query,
        columns: sandboxResult.columns,
        rows: sandboxResult.rows,
        valid: sandboxResult.ok,
        error: sandboxResult.ok ? undefined : sandboxResult.error,
      });
      setOutcome({
        passed: submission.passed,
        xpAwarded: submission.xpAwarded,
        alreadyClaimed: submission.alreadyClaimed,
        checks: submission.checks,
      });
      if (submission.warning) setNotice(submission.warning);
      if (submission.passed) guard.succeed();
      else guard.fail();
    } catch {
      guard.fail();
      setError('The submission could not be saved on this device.');
    }
  };

  const busy = running || submitting;
  const submitDisabled = busy || coolingDown;
  const queryByteCount = byteLength(query);
  const overByteLimit = queryByteCount > SQL_LIMITS.queryBytes;

  const announcement = useMemo(() => {
    if (notice) return notice;
    if (error) {
      // Save failures are announced by the global persistence banner.
      return '';
    }
    if (outcome) {
      return outcome.passed
        ? `Result matches the expected table.${
            outcome.xpAwarded > 0
              ? ` +${outcome.xpAwarded} XP awarded.`
              : outcome.alreadyClaimed
                ? ' This challenge was already rewarded.'
                : ' No XP awarded.'
          }`
        : 'Result does not match the expected table yet.';
    }
    if (result) {
      return result.ok
        ? `Query succeeded with ${result.rowCount} row${result.rowCount === 1 ? '' : 's'}.`
        : `Query failed: ${result.error}`;
    }
    return '';
  }, [error, notice, outcome, result]);

  return (
    <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <WorkspaceHeader
        backLabel="All SQL"
        onBack={onBack}
        title={challenge.title}
        badges={
          <>
            <DifficultyBadge difficulty={challenge.difficulty} />
            <Pill tone="neutral">{challenge.duration}</Pill>
            <Pill tone="lavender">+{challenge.xp} XP on first success</Pill>
            <Pill tone="neutral">
              Expected {challenge.expected.rows.length} rows
            </Pill>
            {solved && <Pill tone="mint">Solved ✓</Pill>}
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-12">
        <Panel className="flex min-w-0 flex-col gap-4 xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title-md text-primary-text">Problem</h2>
            <button
              type="button"
              onClick={() => setShowSchema((value) => !value)}
              aria-expanded={showSchema}
              aria-controls="sql-schema-details"
              className={`inline-flex items-center gap-1 rounded-full border border-border bg-light-surface px-3 py-1 font-label-sm text-primary-text transition-colors hover:bg-light-surface-subtle ${FOCUS_RING}`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {showSchema ? 'expand_less' : 'expand_more'}
              </span>
              {showSchema ? 'Hide schema' : 'Show schema & seed'}
            </button>
          </div>
          <p className="break-words whitespace-pre-wrap font-body-md leading-relaxed text-primary-text">
            {challenge.promptDetails}
          </p>

          <div className="flex items-start gap-2 rounded-xl bg-yellow/60 p-3.5 font-body-sm text-on-yellow">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
              lightbulb
            </span>
            <p className="min-w-0 break-words">
              <strong>Hint:</strong> {challenge.hint}
            </p>
          </div>

          <div className="flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-light-surface-subtle p-3">
            <p className="font-label-sm text-secondary-text">Expected columns</p>
            <p className="break-words font-code text-xs text-primary-text">
              {challenge.expected.columns.join(', ')}
            </p>
          </div>

          {showSchema && (
            <div id="sql-schema-details" className="flex min-w-0 flex-col gap-2">
              <p className="font-label-sm text-secondary-text">Schema</p>
              <pre className="max-h-48 overflow-auto rounded-xl bg-dark-card p-3 font-code text-[11px] leading-relaxed text-white">
                {challenge.schemaSql}
              </pre>
              <p className="font-label-sm text-secondary-text">Seed data</p>
              <pre className="max-h-48 overflow-auto rounded-xl bg-dark-card p-3 font-code text-[11px] leading-relaxed text-white">
                {challenge.seedSql}
              </pre>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-xl bg-soft-blue/50 p-3 font-body-sm text-on-soft-blue">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
              info
            </span>
            <p className="min-w-0 break-words">
              Results are compared to a fixed expected table. Order matters, so include the
              requested ORDER BY.
            </p>
          </div>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4 xl:col-span-7">
          <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-dark-card p-4 text-white shadow-xs sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-label-sm uppercase tracking-wide text-lavender">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  terminal
                </span>
                SQL query
              </span>
              <button
                type="button"
                onClick={() => {
                  setQuery(challenge.starterCode);
                  setResult(null);
                  setLastRunQuery(null);
                  setOutcome(null);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-label-sm text-white/75 underline-offset-2 transition-colors hover:bg-white/10 hover:text-white ${FOCUS_RING_DARK}`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  restart_alt
                </span>
                Reset starter
              </button>
            </div>
            <textarea
              rows={11}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              {...editorProtection}
              spellCheck={false}
              aria-label={`SQL query editor for ${challenge.title}`}
              className="min-h-[200px] w-full resize-y rounded-xl border border-white/10 bg-white/5 p-3.5 font-code text-xs leading-relaxed text-white focus:border-lavender/50 focus:outline-none focus:ring-2 focus:ring-lavender sm:p-4"
            />
            <p className="flex items-start gap-1.5 font-label-sm text-white/70">
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[14px]" aria-hidden="true">
                lock
              </span>
              <span>
                Pasting and drag-and-drop are disabled in this editor. Type your query or use
                keyboard input.
              </span>
            </p>
            <div className="flex flex-col gap-3 border-t border-white/10 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 font-label-sm text-white/70">
                <span>
                  Read-only • max {SQL_LIMITS.maxRows.toLocaleString()} rows •{' '}
                  {SQL_LIMITS.timeoutMs / 1000}s hard deadline
                </span>
                <span
                  className={`tabular-nums ${overByteLimit ? 'font-semibold text-pink' : undefined}`}
                >
                  {queryByteCount.toLocaleString()} /{' '}
                  {SQL_LIMITS.queryBytes.toLocaleString()} bytes
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:justify-end">
                <button
                  type="button"
                  onClick={() => void runQuery()}
                  disabled={busy}
                  aria-busy={running}
                  className={`inline-flex h-9 items-center justify-center rounded-full bg-white px-4 font-body-sm text-[#202124] transition-colors hover:bg-lavender disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING_DARK}`}
                >
                  {running ? 'Running…' : 'Run query'}
                </button>
                <PrimaryButton
                  tone="mint"
                  onClick={() => void submit()}
                  disabled={submitDisabled}
                  aria-busy={submitting}
                  className="w-full sm:w-auto"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    check
                  </span>
                  {submitting ? 'Submitting…' : coolingDown ? 'Please wait…' : 'Submit result'}
                </PrimaryButton>
              </div>
            </div>
          </section>

          {result && (
            <Panel className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-title-md text-primary-text">Sandbox result</h2>
                {result.ok ? (
                  <Pill tone="mint">
                    {result.rowCount} row{result.rowCount === 1 ? '' : 's'}
                  </Pill>
                ) : (
                  <Pill tone="pink">
                    {CODE_BY_ERROR[result.code ?? 'sandbox_error'] ?? 'Failed'}
                  </Pill>
                )}
              </div>

              {!result.ok && (
                <p className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink">
                  <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                    error
                  </span>
                  <span className="min-w-0 break-words">{result.error}</span>
                </p>
              )}

              {result.ok && result.columns.length > 0 && (
                <div className="max-h-80 w-full overflow-auto rounded-xl border border-border">
                  <table className="w-full border-collapse text-left font-code text-xs">
                    <caption className="sr-only">SQL query result table</caption>
                    <thead className="sticky top-0 z-10 bg-light-surface-subtle">
                      <tr>
                        {result.columns.map((column, index) => (
                          <th
                            key={`${column}-${index}`}
                            scope="col"
                            className="whitespace-nowrap border-b border-border px-3 py-2 font-medium text-secondary-text"
                          >
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {result.rows.slice(0, 100).map((row, rowIndex) => (
                        <tr key={rowIndex} className="hover:bg-light-surface-subtle/60">
                          {row.map((cell, cellIndex) => (
                            <td
                              key={cellIndex}
                              className="whitespace-nowrap px-3 py-2 text-primary-text"
                            >
                              {cell === null ? (
                                <span className="text-secondary-text">NULL</span>
                              ) : (
                                String(cell)
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {result.ok && result.columns.length > 0 && result.rows.length === 0 && (
                <p className="font-label-sm text-secondary-text">Query returned 0 rows.</p>
              )}
              {result.ok && result.rows.length > 100 && (
                <p className="font-label-sm text-secondary-text">
                  Showing the first 100 rows of {result.rows.length}.
                </p>
              )}
            </Panel>
          )}

          {outcome && (
            <Panel
              className={
                outcome.passed
                  ? 'border-green/30 bg-mint text-on-mint'
                  : 'border-border bg-light-surface'
              }
            >
              <div className="flex items-start gap-2">
                <span className="material-symbols-outlined mt-0.5 shrink-0 text-[18px]" aria-hidden="true">
                  {outcome.passed ? 'check_circle' : 'error'}
                </span>
                <h2 className="font-title-md">
                  {outcome.passed ? 'Result matches the expected table' : 'Not a match yet'}
                </h2>
              </div>
              <ul className="mt-2 flex flex-col gap-1">
                {outcome.checks.map((check, index) => (
                  <li
                    key={`${check.label}-${index}`}
                    className="min-w-0 break-words font-body-sm"
                  >
                    <span className="mr-1 inline-block w-4" aria-hidden="true">
                      {check.passed ? '✓' : '✕'}
                    </span>
                    {check.label}
                    {check.detail && (
                      <span className="mt-0.5 block break-words pl-5 opacity-80">
                        {check.detail}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 font-body-sm">
                {outcome.xpAwarded > 0
                  ? `+${outcome.xpAwarded} XP awarded for this first successful completion.`
                  : outcome.alreadyClaimed
                    ? 'This challenge was already rewarded. Repeat submissions cannot award XP again.'
                    : 'No XP awarded for this attempt.'}
              </p>
            </Panel>
          )}

          {notice && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink"
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                warning
              </span>
              <span className="min-w-0 break-words">{notice}</span>
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-pink p-3 font-body-sm text-on-pink"
            >
              <span className="material-symbols-outlined mt-0.5 shrink-0 text-[16px]" aria-hidden="true">
                error
              </span>
              <span className="min-w-0 break-words">{error}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
