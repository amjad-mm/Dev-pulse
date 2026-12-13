import React, { useEffect, useState } from "react";
import { useDevPulse } from "@/app/providers/DevPulseContext";
import { IMAGES, TYPING_SNIPPETS } from "@/shared/data/seedData";
import { SmartImage } from "@/shared/components/SmartImage";
import type { ArenaChallenge } from "../types";

const BADGE_CLASS: Record<ArenaChallenge["badgeTone"], string> = {
  mint: "bg-mint text-on-mint",
  "soft-blue": "bg-soft-blue text-on-soft-blue",
  pink: "bg-pink text-on-pink",
  yellow: "bg-yellow text-on-yellow",
};

const DIFF_CLASS: Record<ArenaChallenge["difficultyTone"], string> = {
  lavender: "bg-lavender text-on-lavender",
  mint: "bg-mint text-on-mint",
  pink: "bg-pink text-on-pink",
};

export const ArenaView: React.FC = () => {
  const {
    state,
    challenges,
    leaderboard,
    arenaSubView,
    setArenaSubView,
    selectedChallengeId,
    setSelectedChallengeId,
    completeChallenge,
  } = useDevPulse();

  const [categoryTab, setCategoryTab] = useState<"all" | ArenaChallenge["category"]>("all");

  // Coding workspace state
  const activeChallenge =
    challenges.find((c) => c.id === selectedChallengeId) || challenges[0];
  const [codeValue, setCodeValue] = useState(activeChallenge.starterCode);
  const [showHint, setShowHint] = useState(false);
  const [testOutput, setTestOutput] = useState<{
    passed: boolean;
    lines: string[];
  } | null>(null);

  useEffect(() => {
    setCodeValue(activeChallenge.starterCode);
    setTestOutput(null);
    setShowHint(false);
  }, [activeChallenge.id, activeChallenge.starterCode]);

  // Typing Sprint state
  const [snippetIdx, setSnippetIdx] = useState(0);
  const targetSnippet = TYPING_SNIPPETS[snippetIdx].code;
  const [typedText, setTypedText] = useState("");
  const [typingStart, setTypingStart] = useState<number | null>(null);
  const [typingElapsedSec, setTypingElapsedSec] = useState(0);
  const [typingFinished, setTypingFinished] = useState(false);

  useEffect(() => {
    if (!typingStart || typingFinished) return;
    const timer = setInterval(() => {
      setTypingElapsedSec(Math.max(1, Math.floor((Date.now() - typingStart) / 1000)));
    }, 500);
    return () => clearInterval(timer);
  }, [typingStart, typingFinished]);

  const handleTypingChange = (val: string) => {
    if (typingFinished) return;
    if (!typingStart && val.length > 0) {
      setTypingStart(Date.now());
    }
    setTypedText(val);
    if (val === targetSnippet) {
      setTypingFinished(true);
      completeChallenge("typing-sprint", 60);
    }
  };

  const resetTyping = (nextIdx?: number) => {
    if (typeof nextIdx === "number") setSnippetIdx(nextIdx);
    setTypedText("");
    setTypingStart(null);
    setTypingElapsedSec(0);
    setTypingFinished(false);
  };

  let correctChars = 0;
  for (let i = 0; i < typedText.length; i++) {
    if (typedText[i] === targetSnippet[i]) correctChars++;
  }
  const accuracy =
    typedText.length === 0 ? 100 : Math.round((correctChars / typedText.length) * 100);
  const wpm =
    typingElapsedSec > 0
      ? Math.round((correctChars / 5) / (typingElapsedSec / 60))
      : 0;

  const runChallengeTests = () => {
    if (activeChallenge.id === "ch-lru") {
      try {
        const fn = new Function(`${codeValue}; return createLRUCache;`)();
        const cache = fn(2);
        cache.put(1, 10);
        cache.put(2, 20);
        const r1 = cache.get(1);
        cache.put(3, 30);
        const r2 = cache.get(2);
        const pass = r1 === 10 && r2 === -1;
        setTestOutput({
          passed: pass,
          lines: [
            `Test 1: get(1) => ${r1} (expected 10) ${r1 === 10 ? "PASS" : "FAIL"}`,
            `Test 2: get(2) => ${r2} (expected -1) ${r2 === -1 ? "PASS" : "FAIL"}`,
          ],
        });
      } catch (e) {
        setTestOutput({
          passed: false,
          lines: [e instanceof Error ? e.message : "Runtime error"],
        });
      }
      return;
    }

    if (activeChallenge.id === "ch-logic") {
      try {
        const fn = new Function(`${codeValue}; return canFinishTasks;`)();
        const t1 = fn(4, [
          [1, 0],
          [2, 1],
          [3, 2],
        ]);
        const t2 = fn(2, [
          [1, 0],
          [0, 1],
        ]);
        const pass = t1 === true && t2 === false;
        setTestOutput({
          passed: pass,
          lines: [
            `Test 1 (valid DAG): ${String(t1)} (expected true) ${t1 === true ? "PASS" : "FAIL"}`,
            `Test 2 (cycle): ${String(t2)} (expected false) ${t2 === false ? "PASS" : "FAIL"}`,
          ],
        });
      } catch (e) {
        setTestOutput({
          passed: false,
          lines: [e instanceof Error ? e.message : "Runtime error"],
        });
      }
      return;
    }

    if (activeChallenge.id === "ch-sql") {
      const upper = codeValue.toUpperCase();
      const hasDenseRank = upper.includes("DENSE_RANK");
      const hasPartition = upper.includes("PARTITION BY");
      const hasLimitFilter = upper.includes("<= 3") || upper.includes("< 4");
      const pass = hasDenseRank && hasPartition && hasLimitFilter;
      setTestOutput({
        passed: pass,
        lines: [
          `DENSE_RANK() window check: ${hasDenseRank ? "PASS" : "Missing DENSE_RANK()"}`,
          `PARTITION BY department check: ${hasPartition ? "PASS" : "Missing PARTITION BY"}`,
          `Top-3 salary filter check: ${hasLimitFilter ? "PASS" : "Filter top 3 ranks"}`,
          pass ? "Result sample: Engineering (3 rows), Design (2 rows) — 5 rows returned" : "",
        ].filter(Boolean),
      });
      return;
    }

    // Debugging hook check
    const hasRef = codeValue.includes("Ref") || codeValue.includes("ref");
    const hasClearTimeout = codeValue.includes("clearTimeout");
    const pass = hasRef && hasClearTimeout;
    setTestOutput({
      passed: pass,
      lines: [
        `Latest callback ref check: ${hasRef ? "PASS" : "Use a ref for latest fn"}`,
        `Timer cancellation check: ${hasClearTimeout ? "PASS" : "Missing clearTimeout"}`,
      ],
    });
  };

  // Subview: Typing Game
  if (arenaSubView === "typing") {
    return (
      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setArenaSubView("overview")}
              className="h-9 inline-flex items-center gap-1.5 rounded-full border border-border bg-light-surface px-4 font-body-sm text-primary-text hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              Arena
            </button>
            <div>
              <h1 className="font-headline-lg text-primary-text">Code Typing Sprint</h1>
              <p className="font-body-sm text-secondary-text">
                Type the real code snippet below cleanly to earn +60 XP.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {TYPING_SNIPPETS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                onClick={() => resetTyping(idx)}
                className={`h-8 rounded-full px-3.5 font-label-sm ${
                  snippetIdx === idx
                    ? "bg-dark-card text-white"
                    : "border border-border bg-light-surface text-primary-text"
                }`}
              >
                {s.language}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-2xl border border-border bg-pink/40 p-4">
            <span className="font-label-sm text-secondary-text">Speed</span>
            <p className="font-stat-lg text-primary-text tabular-nums">{wpm} WPM</p>
          </div>
          <div className="rounded-2xl border border-border bg-mint/50 p-4">
            <span className="font-label-sm text-secondary-text">Accuracy</span>
            <p className="font-stat-lg text-primary-text tabular-nums">{accuracy}%</p>
          </div>
          <div className="rounded-2xl border border-border bg-lavender/50 p-4">
            <span className="font-label-sm text-secondary-text">Progress</span>
            <p className="font-stat-lg text-primary-text tabular-nums">
              {Math.min(100, Math.round((typedText.length / targetSnippet.length) * 100))}%
            </p>
          </div>
        </div>

        <section className="rounded-2xl border border-border bg-dark-card text-white p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="font-title-md text-white">{TYPING_SNIPPETS[snippetIdx].title}</span>
            <button
              type="button"
              onClick={() => resetTyping()}
              className="rounded-full bg-white/10 text-white px-3 py-1 font-label-sm hover:bg-white/20"
            >
              Restart
            </button>
          </div>

          <div className="rounded-xl bg-white/5 border border-white/10 p-4 font-code text-sm leading-relaxed whitespace-pre-wrap select-none">
            {targetSnippet.split("").map((ch, idx) => {
              let cls = "text-white/45";
              if (idx < typedText.length) {
                cls = typedText[idx] === ch ? "text-mint" : "bg-error/40 text-white";
              } else if (idx === typedText.length) {
                cls = "bg-yellow text-[#202124]";
              }
              return (
                <span key={idx} className={cls}>
                  {ch}
                </span>
              );
            })}
          </div>

          <textarea
            rows={6}
            value={typedText}
            onChange={(e) => handleTypingChange(e.target.value)}
            placeholder="Start typing the snippet above..."
            spellCheck={false}
            className="w-full rounded-xl bg-white text-[#202124] p-4 font-code text-sm focus:outline-none focus:ring-2 focus:ring-lavender"
          />

          {typingFinished && (
            <div className="rounded-xl bg-mint text-on-mint p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-title-md">Sprint Complete! +60 XP earned</p>
                <p className="font-body-sm">
                  Finished at {wpm} WPM with {accuracy}% accuracy in {typingElapsedSec}s.
                </p>
              </div>
              <button
                type="button"
                onClick={() => resetTyping((snippetIdx + 1) % TYPING_SNIPPETS.length)}
                className="rounded-full bg-dark-card text-white px-4 py-2 font-body-sm"
              >
                Next Snippet
              </button>
            </div>
          )}
        </section>
      </main>
    );
  }

  // Subview: Full Leaderboard
  if (arenaSubView === "leaderboard") {
    return (
      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setArenaSubView("overview")}
              className="h-9 inline-flex items-center gap-1.5 rounded-full border border-border bg-light-surface px-4 font-body-sm text-primary-text hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              Arena
            </button>
            <div>
              <h1 className="font-headline-lg text-primary-text">Bridgeon Cohort Leaderboard</h1>
              <p className="font-body-sm text-secondary-text">
                Live Batch B24 XP standings across challenges, SQL blitz, and typing sprints.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-light-surface overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-light-surface-subtle font-label-sm text-secondary-text">
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Developer</th>
                <th className="py-3 px-4 text-right">Streak</th>
                <th className="py-3 px-4 text-right">Solved</th>
                <th className="py-3 px-4 text-right">Total XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-body-sm">
              {leaderboard.map((row) => (
                <tr
                  key={row.name}
                  className={row.isMe ? "bg-lavender/45 font-medium" : "hover:bg-light-surface-subtle/60"}
                >
                  <td className="py-3 px-4 tabular-nums font-semibold">#{row.rank}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <SmartImage
                        src={row.avatar}
                        alt={row.name}
                        className="w-8 h-8 rounded-full object-cover"
                        fallbackText={row.name.slice(0, 2)}
                      />
                      <div>
                        <p className="text-primary-text">
                          {row.name} {row.isMe ? "(You)" : ""}
                        </p>
                        <p className="font-label-sm text-secondary-text">{row.batch}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">{row.streak}d</td>
                  <td className="py-3 px-4 text-right tabular-nums">{row.solved}</td>
                  <td className="py-3 px-4 text-right tabular-nums font-semibold">
                    {row.xp.toLocaleString()} XP
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    );
  }

  // Subview: Coding / SQL Challenge Workspace
  if (arenaSubView === "coding" || arenaSubView === "sql") {
    const solved = state.solvedChallengeIds.includes(activeChallenge.id);
    return (
      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setArenaSubView("overview")}
              className="h-9 inline-flex items-center gap-1.5 rounded-full border border-border bg-light-surface px-4 font-body-sm text-primary-text hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              Arena
            </button>
            <div>
              <h1 className="font-headline-lg text-primary-text">{activeChallenge.title}</h1>
              <p className="font-body-sm text-secondary-text">
                {activeChallenge.difficulty} • {activeChallenge.duration} • +{activeChallenge.xp} XP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {solved && (
              <span className="font-label-sm bg-mint text-on-mint rounded-full px-3 py-1">
                Completed ✓
              </span>
            )}
            <button
              type="button"
              onClick={runChallengeTests}
              className="h-9 rounded-full border border-border bg-light-surface px-4 font-body-sm text-primary-text hover:bg-light-surface-subtle"
            >
              Run Tests
            </button>
            <button
              type="button"
              onClick={() => {
                runChallengeTests();
                completeChallenge(activeChallenge.id);
              }}
              className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm hover:opacity-90"
            >
              Submit (+{activeChallenge.xp} XP)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <section className="xl:col-span-5 rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${BADGE_CLASS[activeChallenge.badgeTone]}`}>
                {activeChallenge.badgeLabel}
              </span>
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="font-label-sm text-primary-text underline"
              >
                {showHint ? "Hide hint" : "Show mentor hint"}
              </button>
            </div>

            <p className="font-body-md text-primary-text">{activeChallenge.promptDetails}</p>

            {showHint && (
              <div className="rounded-xl bg-yellow/60 text-on-yellow p-3.5 font-body-sm">
                <strong>Hint:</strong> {activeChallenge.solutionHint}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <h2 className="font-title-md text-primary-text">Sample Test Cases</h2>
              {activeChallenge.testCases.map((tc, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-light-surface-subtle border border-border p-3 font-code text-xs flex flex-col gap-1"
                >
                  <span className="text-secondary-text">Input: {tc.input}</span>
                  <span className="text-primary-text font-medium">Expected: {tc.expected}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="xl:col-span-7 rounded-2xl border border-border bg-dark-card text-white p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-lavender uppercase">{activeChallenge.language}</span>
              <button
                type="button"
                onClick={() => setCodeValue(activeChallenge.starterCode)}
                className="font-label-sm text-white/75 hover:text-white underline"
              >
                Reset Starter
              </button>
            </div>

            <textarea
              rows={14}
              value={codeValue}
              onChange={(e) => setCodeValue(e.target.value)}
              spellCheck={false}
              className="w-full rounded-xl bg-white/5 border border-white/10 p-4 font-code text-xs text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-lavender"
            />

            {testOutput && (
              <div
                className={`rounded-xl p-3.5 font-code text-xs flex flex-col gap-1 ${
                  testOutput.passed ? "bg-mint text-on-mint" : "bg-pink text-on-pink"
                }`}
              >
                <strong>{testOutput.passed ? "All Checks Passed ✓" : "Needs Attention"}</strong>
                {testOutput.lines.map((line, idx) => (
                  <span key={idx}>{line}</span>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    );
  }

  // Overview Screen (Matches DevPulse___Arena.html)
  const visibleChallenges =
    categoryTab === "all"
      ? challenges
      : challenges.filter((c) => c.category === categoryTab);

  return (
    <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-primary-text">Coding Arena</h1>
          <p className="font-body-sm text-secondary-text">
            Sharpen algorithms, SQL, debugging, and reasoning with timed Bridgeon challenges.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setArenaSubView("leaderboard")}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-light-surface px-4 font-body-sm text-primary-text hover:bg-light-surface-subtle"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              leaderboard
            </span>
            <span>Full Leaderboard</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedChallengeId("ch-lru");
              setArenaSubView("coding");
            }}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-5 font-body-sm hover:bg-[#202124]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              bolt
            </span>
            <span>Daily Challenge</span>
          </button>
        </div>
      </div>

      {/* Top 4 Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <article className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-body-sm text-secondary-text">Total XP</span>
            <span className="w-7 h-7 rounded-full bg-lavender text-on-lavender inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                bolt
              </span>
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-stat-lg-mobile xl:font-stat-lg text-primary-text tabular-nums">
              {state.profile.xp.toLocaleString()}
            </span>
            <span className="font-label-sm bg-mint text-on-mint rounded-full px-2 py-0.5 tabular-nums">
              +240
            </span>
          </div>
        </article>

        <article className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-body-sm text-secondary-text">Current Rank</span>
            <span className="w-7 h-7 rounded-full bg-pink text-on-pink inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                military_tech
              </span>
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-stat-lg-mobile xl:font-stat-lg text-primary-text tabular-nums">
              #{state.profile.rank}
            </span>
            <span className="font-label-sm bg-soft-blue text-on-soft-blue rounded-full px-2 py-0.5">
              Top 5%
            </span>
          </div>
        </article>

        <article className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-body-sm text-secondary-text">Completed</span>
            <span className="w-7 h-7 rounded-full bg-mint text-on-mint inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                task_alt
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-stat-lg-mobile xl:font-stat-lg text-primary-text tabular-nums">
              {state.profile.challengesSolved}
            </span>
            <span className="font-label-sm text-secondary-text">challenges</span>
          </div>
        </article>

        <article className="rounded-2xl bg-yellow text-on-yellow border border-border p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="font-body-sm text-[#202124]">Daily Streak</span>
            <span className="w-7 h-7 rounded-full bg-white text-[#202124] inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                local_fire_department
              </span>
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-stat-lg-mobile xl:font-stat-lg text-[#202124] tabular-nums">
              {state.profile.streakDays}d
            </span>
            <span className="font-label-sm bg-white text-[#202124] rounded-full px-2 py-0.5">
              Active
            </span>
          </div>
        </article>
      </div>

      {/* Arena Games Showcase */}
      <section aria-labelledby="arena-games-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="arena-games-heading" className="font-headline-md text-primary-text">
              Arena Games
            </h2>
            <p className="font-body-sm text-secondary-text">
              Pick a live game mode to earn bonus XP and climb the Bridgeon leaderboard.
            </p>
          </div>
          <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-3 py-1">
            3 Live Modes • More Coming
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
          {/* Typing Game */}
          <article className="rounded-2xl bg-pink text-on-pink border border-border overflow-hidden flex flex-col justify-between">
            <SmartImage
              src={IMAGES.cardTyping}
              alt="3D pastel keyboard keycaps and timer"
              className="w-full h-28 object-cover"
              fallbackIcon="keyboard"
            />
            <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5">
                    Typing Game
                  </span>
                  <span className="font-label-sm text-[#202124] tabular-nums">+60 XP</span>
                </div>
                <h3 className="font-title-md text-on-pink">Code Typing Sprint</h3>
                <p className="font-body-sm text-[#202124]">
                  Race peers on real React &amp; JS syntax for WPM and accuracy.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setArenaSubView("typing")}
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-4 font-body-sm hover:bg-[#202124] transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  keyboard
                </span>
                <span>Play Typing</span>
              </button>
            </div>
          </article>

          {/* Coding Competition */}
          <article className="rounded-2xl bg-dark-card text-white border border-border overflow-hidden flex flex-col justify-between">
            <SmartImage
              src={IMAGES.cardCoding}
              alt="3D dark code battle terminal"
              className="w-full h-28 object-cover"
              fallbackIcon="swords"
              fallbackBg="bg-white/10 text-white"
            />
            <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                    Live Battle
                  </span>
                  <span className="font-label-sm text-mint tabular-nums">+150 XP</span>
                </div>
                <h3 className="font-title-md text-white">Coding Competition</h3>
                <p className="font-body-sm text-white/90">
                  Timed cohort algorithm duels with live test-case scoring.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedChallengeId("ch-lru");
                  setArenaSubView("coding");
                }}
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-white text-[#202124] px-4 font-body-sm hover:bg-lavender transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  swords
                </span>
                <span>Enter Battle</span>
              </button>
            </div>
          </article>

          {/* SQL Query Rush */}
          <article className="rounded-2xl bg-lavender text-on-lavender border border-border overflow-hidden flex flex-col justify-between">
            <SmartImage
              src={IMAGES.cardSql}
              alt="3D pastel SQL layers"
              className="w-full h-28 object-cover"
              fallbackIcon="database"
            />
            <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5">
                    SQL Blitz
                  </span>
                  <span className="font-label-sm text-[#202124] tabular-nums">+90 XP</span>
                </div>
                <h3 className="font-title-md text-on-lavender">SQL Query Rush</h3>
                <p className="font-body-sm text-[#202124]">
                  Solve joins, window functions, and schema puzzles fast.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedChallengeId("ch-sql");
                  setArenaSubView("sql");
                }}
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-4 font-body-sm hover:bg-[#202124] transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  database
                </span>
                <span>Play SQL Rush</span>
              </button>
            </div>
          </article>

          {/* Extensible Slot */}
          <article className="rounded-2xl bg-light-surface-subtle border border-dashed border-[#A9B9F7] p-4 flex flex-col items-center justify-center text-center gap-3">
            <span className="w-11 h-11 rounded-full bg-soft-blue text-on-soft-blue inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                sports_esports
              </span>
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-title-md text-primary-text">More Arena Games</h3>
              <p className="font-body-sm text-secondary-text">
                Space ready for Regex Rush, CSS Battle, and System Quiz.
              </p>
            </div>
            <span className="font-label-sm bg-light-surface text-primary-text border border-border rounded-full px-3 py-1">
              Next Season Slot
            </span>
          </article>
        </div>
      </section>

      {/* Split Layout: Challenges (8 cols) + Top 3 Leaderboard & Achievements (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2.5" role="tablist">
            {(
              [
                { id: "all", label: "Coding Challenges" },
                { id: "sql", label: "SQL Challenges" },
                { id: "debugging", label: "Debugging" },
                { id: "logic", label: "Logical Reasoning" },
              ] as const
            ).map((tab) => {
              const active = categoryTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryTab(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 font-label-sm transition-colors ${
                    active
                      ? "bg-dark-card text-white"
                      : "bg-light-surface text-secondary-text border border-border hover:text-primary-text"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {visibleChallenges.map((ch) => {
              const isSolved = state.solvedChallengeIds.includes(ch.id);
              if (ch.featured) {
                return (
                  <article
                    key={ch.id}
                    className="rounded-2xl bg-dark-card text-white p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                        {isSolved ? "Solved ✓" : ch.badgeLabel}
                      </span>
                      <span className="font-label-sm text-white">{ch.duration}</span>
                    </div>
                    <div>
                      <h2 className="font-title-md text-white mb-1">{ch.title}</h2>
                      <p className="font-body-sm text-white/90">{ch.description}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-2.5 py-0.5">
                        {ch.difficulty}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedChallengeId(ch.id);
                          setArenaSubView("coding");
                        }}
                        className="h-9 inline-flex items-center justify-center rounded-full bg-white text-[#202124] px-4 font-body-sm hover:bg-lavender transition-colors"
                      >
                        {isSolved ? "Review Solution" : "Start Challenge"}
                      </button>
                    </div>
                  </article>
                );
              }

              return (
                <article
                  key={ch.id}
                  className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${BADGE_CLASS[ch.badgeTone]}`}>
                      {isSolved ? "Solved ✓" : ch.badgeLabel}
                    </span>
                    <span className="font-label-sm text-secondary-text">{ch.duration}</span>
                  </div>
                  <div>
                    <h2 className="font-title-md text-primary-text mb-1">{ch.title}</h2>
                    <p className="font-body-sm text-secondary-text">{ch.description}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${DIFF_CLASS[ch.difficultyTone]}`}>
                      {ch.difficulty}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedChallengeId(ch.id);
                        setArenaSubView(ch.category === "sql" ? "sql" : "coding");
                      }}
                      className="h-9 inline-flex items-center justify-center rounded-full border border-border bg-light-surface text-primary-text px-4 font-body-sm hover:bg-light-surface-subtle"
                    >
                      View Details
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Right Column: Top 3 Leaderboard Preview + Recent Achievements */}
        <aside aria-label="Leaderboard preview and achievements" className="xl:col-span-4 flex flex-col gap-4">
          <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Top 3 Leaderboard</h2>
              <button
                type="button"
                onClick={() => setArenaSubView("leaderboard")}
                className="font-body-sm text-primary-text hover:underline"
              >
                See all
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {leaderboard.slice(0, 3).map((entry, idx) => {
                const rowStyles = [
                  "bg-yellow text-[#202124]",
                  "bg-pink text-[#202124]",
                  "bg-mint text-[#202124]",
                ][idx];
                const placeLabel = ["1st Place", "2nd Place", "3rd Place"][idx];
                return (
                  <div
                    key={entry.name}
                    className={`flex items-center justify-between rounded-xl px-3 py-2.5 border border-border/40 ${rowStyles}`}
                  >
                    <div className="flex items-center gap-2.5">
                      {idx === 0 ? (
                        <span className="w-6 h-6 rounded-full bg-dark-card text-white inline-flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            crown
                          </span>
                        </span>
                      ) : (
                        <span className="w-6 h-6 rounded-full bg-white text-[#202124] inline-flex items-center justify-center font-label-sm tabular-nums shrink-0">
                          #{idx + 1}
                        </span>
                      )}
                      <SmartImage
                        src={entry.avatar}
                        alt={entry.name}
                        className="w-8 h-8 rounded-full object-cover border border-white"
                        fallbackText={entry.name.slice(0, 2)}
                      />
                      <div>
                        <p className="font-body-sm font-medium text-[#202124]">{entry.name}</p>
                        <p className="font-label-sm text-[#202124]/80">{placeLabel}</p>
                      </div>
                    </div>
                    <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5 tabular-nums">
                      {entry.xp.toLocaleString()} XP
                    </span>
                  </div>
                );
              })}

              {/* Current User Position */}
              <div className="flex items-center justify-between rounded-xl bg-lavender px-3 py-2 border border-[#A9B9F7]">
                <div className="flex items-center gap-2.5">
                  <span className="font-label-sm text-on-lavender tabular-nums w-6 text-center">
                    #{state.profile.rank}
                  </span>
                  <SmartImage
                    src={state.profile.avatar}
                    alt={state.profile.name}
                    className="w-7 h-7 rounded-full object-cover"
                    fallbackText="AM"
                  />
                  <span className="font-body-sm text-on-lavender">
                    {state.profile.name} (You)
                  </span>
                </div>
                <span className="font-label-sm text-on-lavender tabular-nums">
                  {state.profile.xp.toLocaleString()} XP
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
            <h2 className="font-headline-md text-primary-text">Recent achievements</h2>
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3 rounded-xl bg-mint p-3">
                <span className="w-8 h-8 rounded-full bg-white text-[#202124] inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    workspace_premium
                  </span>
                </span>
                <div>
                  <p className="font-title-md text-on-mint">14-Day Streak</p>
                  <p className="font-label-sm text-[#202124]">Solved 14 consecutive dailies</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-pink p-3">
                <span className="w-8 h-8 rounded-full bg-white text-[#202124] inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    speed
                  </span>
                </span>
                <div>
                  <p className="font-title-md text-on-pink">SQL Speedster</p>
                  <p className="font-label-sm text-[#202124]">Top 10% runtime in SQL Arena</p>
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
};
