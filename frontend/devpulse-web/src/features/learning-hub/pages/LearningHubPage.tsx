import React, { useMemo, useState } from "react";
import { useDevPulse } from "@/app/providers/DevPulseContext";
import { SmartImage } from "@/shared/components/SmartImage";
import type { LearningQuestion } from "../types";

const TECH_STACKS: Array<{
  label: string;
  value: string;
  chipClass: string;
}> = [
  { label: "All Stacks", value: "all", chipClass: "bg-light-surface-subtle text-primary-text border border-border" },
  { label: "Angular", value: "Angular", chipClass: "bg-light-surface-subtle text-primary-text border border-border" },
  { label: "React", value: "React", chipClass: "bg-pink text-on-pink" },
  { label: ".NET", value: ".NET", chipClass: "bg-lavender text-on-lavender" },
  { label: "Python", value: "Python", chipClass: "bg-soft-blue text-on-soft-blue" },
  { label: "JavaScript", value: "JavaScript", chipClass: "bg-yellow text-on-yellow" },
  { label: "SQL", value: "SQL", chipClass: "bg-mint text-on-mint" },
  { label: "AI/ML", value: "AI/ML", chipClass: "bg-light-surface-subtle text-primary-text border border-border" },
  { label: "Flutter", value: "Flutter", chipClass: "bg-light-surface-subtle text-primary-text border border-border" },
  { label: "Data Science", value: "Data Science", chipClass: "bg-light-surface-subtle text-primary-text border border-border" },
];

const STACK_BADGE_TONE: Record<LearningQuestion["stackTone"], string> = {
  yellow: "bg-yellow text-on-yellow",
  lavender: "bg-lavender text-on-lavender",
  pink: "bg-pink text-on-pink",
  mint: "bg-mint text-on-mint",
  "soft-blue": "bg-soft-blue text-on-soft-blue",
  subtle: "bg-light-surface-subtle text-primary-text border border-border",
};

export const LearningHubView: React.FC = () => {
  const {
    state,
    selectedQuestionId,
    setSelectedQuestionId,
    toggleQuestionUpvote,
    addQuestion,
    addAnswer,
    toggleAcceptAnswer,
  } = useDevPulse();

  const [search, setSearch] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [stackFilter, setStackFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<"trending" | "recent" | "popular">("trending");
  const [askModalOpen, setAskModalOpen] = useState(false);

  // Ask form state
  const [newTitle, setNewTitle] = useState("");
  const [newStack, setNewStack] = useState("React");
  const [newTopic, setNewTopic] = useState<LearningQuestion["topic"]>("architecture");
  const [newDifficulty, setNewDifficulty] = useState<LearningQuestion["difficulty"]>("Intermediate");
  const [newBody, setNewBody] = useState("");
  const [newCode, setNewCode] = useState("");

  // Answer form state
  const [answerBody, setAnswerBody] = useState("");
  const [answerCode, setAnswerCode] = useState("");

  const filteredQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.questions.filter((item) => {
      if (stackFilter !== "all" && item.stack !== stackFilter) return false;
      if (topicFilter !== "all" && item.topic !== topicFilter) return false;
      if (difficultyFilter !== "all" && item.difficulty.toLowerCase() !== difficultyFilter) {
        return false;
      }
      if (q) {
        const match =
          item.title.toLowerCase().includes(q) ||
          item.excerpt.toLowerCase().includes(q) ||
          item.stack.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });

    if (activeTab === "popular") {
      return [...list].sort((a, b) => b.upvotes - a.upvotes);
    }
    if (activeTab === "recent") {
      return list;
    }
    return [...list].sort((a, b) => b.answers.length * 4 + b.upvotes - (a.answers.length * 4 + a.upvotes));
  }, [state.questions, search, topicFilter, difficultyFilter, stackFilter, activeTab]);

  const selectedQuestion = state.questions.find((q) => q.id === selectedQuestionId) || null;

  if (selectedQuestion) {
    return (
      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedQuestionId(null)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-light-surface px-4 py-1.5 font-body-sm text-primary-text hover:bg-light-surface-subtle"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            Back to Learning Hub
          </button>
          <span
            className={`font-label-sm rounded-full px-3 py-1 ${
              selectedQuestion.solved ? "bg-mint text-on-mint" : "bg-yellow text-on-yellow"
            }`}
          >
            {selectedQuestion.solved ? "Solved Thread" : "Open Question"}
          </span>
        </div>

        <article className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${STACK_BADGE_TONE[selectedQuestion.stackTone]}`}>
                {selectedQuestion.stack}
              </span>
              <span className="font-label-sm bg-light-surface-subtle text-primary-text rounded-full px-2.5 py-0.5">
                {selectedQuestion.difficulty}
              </span>
            </div>
            <span className="font-label-sm text-secondary-text">{selectedQuestion.timeAgo}</span>
          </div>

          <h1 className="font-headline-lg text-primary-text">{selectedQuestion.title}</h1>
          <p className="font-body-md text-primary-text whitespace-pre-wrap">{selectedQuestion.body}</p>

          {selectedQuestion.codeSnippet && (
            <div className="rounded-xl bg-dark-card text-white p-4 overflow-x-auto">
              <pre className="font-code text-xs leading-relaxed">
                <code>{selectedQuestion.codeSnippet}</code>
              </pre>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
            <div className="flex items-center gap-2">
              <SmartImage
                src={selectedQuestion.authorAvatar}
                alt={selectedQuestion.author}
                className="w-7 h-7 rounded-full object-cover border border-border"
                fallbackText={selectedQuestion.author.slice(0, 2)}
              />
              <span className="font-body-sm font-medium text-primary-text">
                {selectedQuestion.author}
              </span>
              <span className="font-label-sm text-secondary-text">
                • {selectedQuestion.authorMeta}
              </span>
            </div>
            <button
              type="button"
              onClick={() => toggleQuestionUpvote(selectedQuestion.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-label-sm tabular-nums transition-colors ${
                selectedQuestion.upvotedByMe
                  ? "bg-dark-card text-white"
                  : "border border-border bg-light-surface text-primary-text hover:bg-light-surface-subtle"
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                arrow_upward
              </span>
              {selectedQuestion.upvotes} upvotes
            </button>
          </div>
        </article>

        {/* Answers List */}
        <section className="flex flex-col gap-3">
          <h2 className="font-headline-md text-primary-text">
            Peer &amp; Mentor Answers ({selectedQuestion.answers.length})
          </h2>

          {selectedQuestion.answers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-light-surface p-6 text-center font-body-sm text-secondary-text">
              No answers yet — post the first verified solution below to earn +20 XP.
            </div>
          ) : (
            selectedQuestion.answers.map((ans) => (
              <article
                key={ans.id}
                className={`rounded-2xl border p-5 flex flex-col gap-3 ${
                  ans.accepted
                    ? "border-green bg-mint/20"
                    : "border-border bg-light-surface"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SmartImage
                      src={ans.authorAvatar}
                      alt={ans.author}
                      className="w-7 h-7 rounded-full object-cover"
                      fallbackText={ans.author.slice(0, 2)}
                    />
                    <div>
                      <p className="font-body-sm font-semibold text-primary-text">{ans.author}</p>
                      <p className="font-label-sm text-secondary-text">
                        {ans.authorRole} • {ans.createdAt}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {ans.accepted && (
                      <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5 inline-flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          check_circle
                        </span>
                        Accepted
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleAcceptAnswer(selectedQuestion.id, ans.id)}
                      className="font-label-sm border border-border bg-light-surface text-primary-text rounded-full px-2.5 py-1 hover:bg-light-surface-subtle"
                    >
                      {ans.accepted ? "Unmark" : "Accept Solution"}
                    </button>
                  </div>
                </div>
                <p className="font-body-md text-primary-text whitespace-pre-wrap">{ans.body}</p>
                {ans.code && (
                  <div className="rounded-xl bg-dark-card text-white p-3.5 overflow-x-auto">
                    <pre className="font-code text-xs">
                      <code>{ans.code}</code>
                    </pre>
                  </div>
                )}
              </article>
            ))
          )}
        </section>

        {/* Post Answer Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!answerBody.trim()) return;
            addAnswer(selectedQuestion.id, answerBody.trim(), answerCode);
            setAnswerBody("");
            setAnswerCode("");
          }}
          className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3"
        >
          <h3 className="font-title-md text-primary-text">Post your answer (+20 XP)</h3>
          <textarea
            rows={3}
            required
            value={answerBody}
            onChange={(e) => setAnswerBody(e.target.value)}
            placeholder="Explain the root cause and solution clearly..."
            className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          />
          <textarea
            rows={3}
            value={answerCode}
            onChange={(e) => setAnswerCode(e.target.value)}
            placeholder="Optional code snippet..."
            className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-code text-xs text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm hover:opacity-90"
            >
              Submit Answer
            </button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-primary-text">Learning Hub</h1>
          <p className="font-body-sm text-secondary-text">
            Ask technical questions, share verified solutions, and learn across Bridgeon stacks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAskModalOpen(true)}
          className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-5 font-body-sm hover:bg-[#202124] transition-colors shrink-0"
        >
          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
            add
          </span>
          <span>Ask a Question</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <section aria-label="Search and filter questions" className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <label className="md:col-span-6 relative flex items-center">
            <span className="sr-only">Search technical questions</span>
            <span
              className="material-symbols-outlined text-[18px] text-secondary-text absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search React hooks, .NET EF Core, SQL joins..."
              className="w-full rounded-full bg-light-surface-subtle border border-border pl-10 pr-4 py-2 font-body-sm text-primary-text placeholder:text-muted-text focus:bg-light-surface focus:border-outer-bg focus:ring-2 focus:ring-lavender focus:outline-none"
            />
          </label>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by topic"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="w-full rounded-full bg-light-surface border border-border px-3.5 py-2 font-body-sm text-primary-text focus:border-outer-bg focus:ring-2 focus:ring-lavender focus:outline-none"
            >
              <option value="all">All topics</option>
              <option value="architecture">Architecture &amp; Patterns</option>
              <option value="debugging">Debugging &amp; Errors</option>
              <option value="performance">Performance</option>
              <option value="database">Database &amp; Queries</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="w-full rounded-full bg-light-surface border border-border px-3.5 py-2 font-body-sm text-primary-text focus:border-outer-bg focus:ring-2 focus:ring-lavender focus:outline-none"
            >
              <option value="all">All difficulty levels</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
        </div>

        {/* Technology Filter Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1" role="group" aria-label="Technology categories">
          {TECH_STACKS.map((stack) => {
            const active = stackFilter === stack.value;
            return (
              <button
                key={stack.value}
                type="button"
                onClick={() => setStackFilter(stack.value)}
                className={`rounded-full px-3 py-1 font-label-sm transition-colors ${
                  active ? "bg-dark-card text-white" : stack.chipClass
                }`}
              >
                {stack.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Split: Questions Feed (8 cols) + Right Rail (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5">
            <div className="flex items-center gap-2" role="tablist" aria-label="Question sort order">
              {(
                [
                  { id: "trending", label: "Trending" },
                  { id: "recent", label: "Recently added" },
                  { id: "popular", label: "Popular" },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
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
            <span className="font-label-sm text-secondary-text tabular-nums">
              Showing {filteredQuestions.length} of {state.questions.length} questions
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {filteredQuestions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center flex flex-col items-center gap-2">
                <p className="font-title-md text-primary-text">No matching questions found</p>
                <p className="font-body-sm text-secondary-text">
                  Try clearing your stack filter or ask this question to the Bridgeon cohort.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStackFilter("all");
                    setTopicFilter("all");
                    setDifficultyFilter("all");
                  }}
                  className="mt-1 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text hover:bg-light-surface-subtle"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredQuestions.map((q) => (
                <article
                  key={q.id}
                  className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3 hover:border-outer-bg transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${STACK_BADGE_TONE[q.stackTone]}`}>
                        {q.stack}
                      </span>
                      <span className="font-label-sm bg-light-surface-subtle text-primary-text rounded-full px-2.5 py-0.5">
                        {q.difficulty}
                      </span>
                      {q.solved && (
                        <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                          Solved
                        </span>
                      )}
                    </div>
                    <span className="font-label-sm text-secondary-text tabular-nums">{q.timeAgo}</span>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedQuestionId(q.id)}
                      className="text-left hover:underline"
                    >
                      <h2 className="font-title-md text-primary-text mb-1">{q.title}</h2>
                    </button>
                    <p className="font-body-sm text-secondary-text">{q.excerpt}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                    <div className="flex items-center gap-2">
                      <SmartImage
                        src={q.authorAvatar}
                        alt={q.author}
                        className="w-6 h-6 rounded-full object-cover border border-border"
                        fallbackText={q.author.slice(0, 2)}
                      />
                      <span className="font-label-sm text-primary-text">{q.author}</span>
                      <span className="font-label-sm text-secondary-text">• {q.authorMeta}</span>
                    </div>
                    <div className="flex items-center gap-3 text-secondary-text tabular-nums">
                      <button
                        type="button"
                        onClick={() => toggleQuestionUpvote(q.id)}
                        className={`inline-flex items-center gap-1 font-label-sm px-2 py-0.5 rounded-full transition-colors ${
                          q.upvotedByMe ? "bg-lavender text-on-lavender" : "text-primary-text hover:bg-light-surface-subtle"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          arrow_upward
                        </span>
                        {q.upvotes}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedQuestionId(q.id)}
                        className="inline-flex items-center gap-1 font-label-sm text-primary-text hover:underline"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          chat_bubble
                        </span>
                        {q.answers.length} answers
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>

        {/* Right Column */}
        <aside aria-label="Categories and popular threads" className="xl:col-span-4 flex flex-col gap-4">
          <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
            <h2 className="font-headline-md text-primary-text">Question categories</h2>
            <div className="flex flex-col gap-2">
              {[
                { label: "Frontend & State", count: 64, tone: "bg-pink text-on-pink", stack: "React" },
                { label: "Backend & APIs", count: 52, tone: "bg-lavender text-on-lavender", stack: ".NET" },
                { label: "Databases & SQL", count: 38, tone: "bg-mint text-on-mint", stack: "SQL" },
                { label: "AI/ML & Python", count: 30, tone: "bg-soft-blue text-on-soft-blue", stack: "Python" },
              ].map((cat) => (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setStackFilter(cat.stack)}
                  className="flex items-center justify-between rounded-xl bg-light-surface-subtle px-3 py-2 hover:bg-sidebar transition-colors text-left"
                >
                  <span className="font-body-sm text-primary-text">{cat.label}</span>
                  <span className={`font-label-sm rounded-full px-2 py-0.5 tabular-nums ${cat.tone}`}>
                    {cat.count}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
            <h2 className="font-headline-md text-primary-text">Popular this week</h2>
            <div className="flex flex-col gap-3 divide-y divide-border">
              {[
                {
                  id: "q-2",
                  title: "JWT refresh token rotation in .NET 8 Web API",
                  meta: "92 upvotes • 18 answers",
                },
                {
                  id: "q-3",
                  title: "Flutter Bloc vs Riverpod for mid-size intern apps",
                  meta: "74 upvotes • 21 answers",
                },
                {
                  id: "q-1",
                  title: "Angular Signals migration checklist from RxJS",
                  meta: "58 upvotes • 12 answers",
                },
              ].map((pop, idx) => (
                <button
                  key={pop.title}
                  type="button"
                  onClick={() => setSelectedQuestionId(pop.id)}
                  className={`${idx === 0 ? "pt-1" : "pt-3"} flex flex-col gap-1 text-left hover:underline`}
                >
                  <span className="font-body-sm text-primary-text">{pop.title}</span>
                  <span className="font-label-sm text-secondary-text tabular-nums">{pop.meta}</span>
                </button>
              ))}
            </div>
          </section>

          <article className="rounded-2xl bg-dark-card text-white p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title-md text-white">Stuck on a bug?</h2>
              <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                Avg 15m reply
              </span>
            </div>
            <p className="font-body-sm text-white/90">
              Share a minimal snippet and get peer + Bridgeon mentor feedback.
            </p>
            <button
              type="button"
              onClick={() => setAskModalOpen(true)}
              className="w-full h-9 inline-flex items-center justify-center rounded-full bg-white text-[#202124] font-body-sm hover:bg-lavender transition-colors"
            >
              Ask a Question
            </button>
          </article>
        </aside>
      </div>

      {/* Ask a Question Modal */}
      {askModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTitle.trim() || !newBody.trim()) return;
              const id = addQuestion({
                title: newTitle.trim(),
                stack: newStack,
                topic: newTopic,
                difficulty: newDifficulty,
                body: newBody.trim(),
                codeSnippet: newCode.trim() || undefined,
              });
              setAskModalOpen(false);
              setNewTitle("");
              setNewBody("");
              setNewCode("");
              setSelectedQuestionId(id);
            }}
            className="w-full max-w-lg rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Ask a Technical Question</h2>
              <button
                type="button"
                onClick={() => setAskModalOpen(false)}
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Question title (e.g. Why is my React effect firing twice?)"
                className="w-full rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
              />

              <div className="grid grid-cols-3 gap-2">
                <select
                  value={newStack}
                  onChange={(e) => setNewStack(e.target.value)}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-body-sm text-primary-text"
                >
                  {["React", ".NET", "JavaScript", "SQL", "Python", "Flutter", "Angular"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value as LearningQuestion["topic"])}
                  className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-body-sm text-primary-text"
                >
                  <option value="architecture">Architecture</option>
                  <option value="debugging">Debugging</option>
                  <option value="performance">Performance</option>
                  <option value="database">Database</option>
                </select>
                <select
                  value={newDifficulty}
                  onChange={(e) =>
                    setNewDifficulty(e.target.value as LearningQuestion["difficulty"])
                  }
                  className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-body-sm text-primary-text"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>

              <textarea
                rows={3}
                required
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Describe what you tried and what went wrong..."
                className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
              />

              <textarea
                rows={3}
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="Optional minimal code snippet..."
                className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-code text-xs text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAskModalOpen(false)}
                className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm hover:opacity-90"
              >
                Publish Question
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
