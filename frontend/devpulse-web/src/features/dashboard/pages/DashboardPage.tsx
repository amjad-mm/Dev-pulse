import React, { useState } from "react";
import { useDevPulse } from "@/app/providers/DevPulseContext";
import { IMAGES } from "@/shared/data/seedData";
import { SmartImage } from "@/shared/components/SmartImage";

const CALENDAR_EVENTS: Record<number, string> = {
  7: "React Hooks Workshop • 4:00 PM",
  13: "Today: Daily LRU Cache Arena (+120 XP)",
  15: "Bridgeon Code Jam: Live DSA & System Design",
  22: "ZestLabs Frontend Pairing Interview",
  24: "Batch B24 Capstone Demo Day",
};

export const DashboardView: React.FC = () => {
  const {
    state,
    setRoute,
    setArenaSubView,
    setSelectedChallengeId,
    setSelectedQuestionId,
    setCommunityTab,
    toggleJoinEvent,
    toggleBookmarkEvent,
    pushToast,
  } = useDevPulse();

  const [selectedDay, setSelectedDay] = useState<number>(13);
  const [showAllSkills, setShowAllSkills] = useState(false);
  const [eventChatOpen, setEventChatOpen] = useState(false);
  const [eventMessages, setEventMessages] = useState([
    { author: "Diya Thomas", text: "Who's pairing up for the System Design round on Dec 15?" },
    { author: "Rohan Verma", text: "I'm bringing caching + Postgres sharding notes!" },
  ]);
  const [eventInput, setEventInput] = useState("");

  const calendarDays = [
    { day: 29, muted: true },
    { day: 30, muted: true },
    { day: 1 },
    { day: 2 },
    { day: 3 },
    { day: 4 },
    { day: 5 },
    { day: 6 },
    { day: 7, event: true },
    { day: 8 },
    { day: 9 },
    { day: 10 },
    { day: 11 },
    { day: 12 },
    { day: 13, today: true },
    { day: 14 },
    { day: 15, event: true },
    { day: 16 },
    { day: 17 },
    { day: 18 },
    { day: 19 },
    { day: 20 },
    { day: 21 },
    { day: 22, event: true },
    { day: 23 },
    { day: 24, event: true },
    { day: 25 },
    { day: 26 },
  ];

  const firstName = state.profile.name.split(" ")[0];
  const seatsFilled = state.joinedEvent ? 13 : 12;
  const seatsPct = Math.round((seatsFilled / 20) * 100);

  return (
    <main className="flex-1 p-4 sm:p-6 grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      {/* Left & Center Main Column (8 cols) */}
      <div className="xl:col-span-8 flex flex-col justify-between gap-5">
        {/* Welcome Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-headline-lg text-primary-text">Welcome back, {firstName}</h1>
            <p className="font-body-sm text-secondary-text">
              Bridgeon Skillversity • Batch B24 • {state.profile.track}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-mint text-on-mint px-3 py-1 font-label-sm tabular-nums">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                workspace_premium
              </span>
              7-Day Streak Badge
            </span>
          </div>
        </div>

        {/* Top Row: Learning Activity + Skill Tracker */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* Learning Activity Card (5 cols) */}
          <article className="md:col-span-5 rounded-2xl bg-light-surface border border-border p-5 flex flex-col justify-between gap-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-title-md text-primary-text">Learning activity</h2>
              <button
                type="button"
                onClick={() => setRoute("learning-hub")}
                className="font-label-sm text-primary-text border border-border rounded-full px-3 py-1 hover:bg-light-surface-subtle transition-colors"
              >
                Details
              </button>
            </header>
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="font-stat-lg-mobile sm:font-stat-lg text-primary-text tabular-nums">
                    {state.profile.challengesSolved}
                  </span>
                  <span className="font-label-sm bg-mint text-on-mint rounded-full px-2 py-0.5 tabular-nums">
                    +12%
                  </span>
                </div>
                <p className="font-body-sm text-secondary-text">Challenges &amp; Q&amp;As completed</p>
              </div>
              <svg viewBox="0 0 88 40" className="w-20 h-10 shrink-0" aria-hidden="true">
                <path
                  d="M4 34 L22 26 L38 29 L56 14 L72 18 L84 6"
                  fill="none"
                  stroke="#29C99A"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </article>

          {/* Skill Tracker Card (7 cols) */}
          <article className="md:col-span-7 rounded-2xl bg-light-surface border border-border p-5 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 flex flex-col justify-between gap-1 min-w-0">
                <h2 className="font-title-md text-primary-text">Skill tracker</h2>
                <div className="flex flex-wrap items-baseline gap-2 pt-2">
                  <span className="font-stat-lg-mobile xl:font-stat-lg text-primary-text tabular-nums">
                    {state.profile.codingHours}h
                  </span>
                  <span className="font-label-sm bg-mint text-on-mint rounded-full px-2 py-0.5 tabular-nums">
                    +14%
                  </span>
                </div>
                <p className="font-body-sm text-secondary-text">Hours spent coding</p>
              </div>

              <div className="sm:col-span-7 flex flex-col gap-3 min-w-0">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-body-sm text-primary-text">React &amp; TypeScript</span>
                    <span className="font-body-sm text-primary-text tabular-nums">68%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
                    <div className="h-full rounded-full bg-green w-[68%]" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-body-sm text-primary-text">.NET Core APIs</span>
                    <span className="font-body-sm text-primary-text tabular-nums">45%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
                    <div className="h-full rounded-full bg-[#A9B9F7] w-[45%]" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-body-sm text-primary-text">SQL &amp; Data Modeling</span>
                    <span className="font-body-sm text-primary-text tabular-nums">32%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
                    <div className="h-full rounded-full bg-yellow w-[32%]" />
                  </div>
                </div>

                {showAllSkills && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {["Tailwind CSS", "REST APIs", "Git & GitHub", "EF Core", "Playwright"].map((s) => (
                      <span
                        key={s}
                        className="font-label-sm bg-light-surface-subtle border border-border rounded-full px-2.5 py-0.5 text-primary-text"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex justify-end pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowAllSkills((v) => !v)}
                    className="font-label-sm text-primary-text hover:underline"
                  >
                    {showAllSkills ? "Hide extra skills" : "+ view 5 more skills"}
                  </button>
                </div>
              </div>
            </div>
          </article>
        </div>

        {/* Middle Row: 3 Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {/* Dark Feature Card: Daily Arena Challenge */}
          <article className="rounded-2xl bg-dark-card text-white p-5 flex flex-col justify-between gap-4">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-body-sm font-semibold text-white">Daily Challenge</h2>
              <span className="font-label-sm bg-mint text-on-mint rounded-full px-2 py-0.5 tabular-nums">
                +120 XP
              </span>
            </header>

            <div className="rounded-xl bg-white text-[#202124] p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-title-md text-[#202124] truncate">LRU Cache</p>
                <p className="font-label-sm text-[#646470]">Medium • 25 min</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRoute("arena");
                  setSelectedChallengeId("ch-lru");
                  setArenaSubView("coding");
                }}
                aria-label="Open LRU Cache challenge"
                className="w-8 h-8 rounded-full border border-[#ECECF2] inline-flex items-center justify-center shrink-0 hover:bg-[#F6F6FB]"
              >
                <span className="material-symbols-outlined text-[18px] text-[#202124]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>

            <footer>
              <button
                type="button"
                onClick={() => {
                  setRoute("arena");
                  setSelectedChallengeId("ch-lru");
                  setArenaSubView("coding");
                }}
                className="w-full rounded-full bg-[#F6F6FB] text-[#202124] py-2 px-3 inline-flex items-center justify-center gap-1.5 font-label-sm hover:bg-lavender transition-colors"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  code
                </span>
                <span>Tap to solve challenge</span>
              </button>
            </footer>
          </article>

          {/* Trending Technical Question */}
          <article className="rounded-2xl bg-light-surface border border-border p-5 flex flex-col justify-between gap-4">
            <header className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SmartImage
                  src={IMAGES.avatarDiya}
                  alt="Diya Thomas"
                  className="w-8 h-8 rounded-full object-cover border border-border"
                  fallbackText="DT"
                />
                <span className="material-symbols-outlined text-[16px] text-secondary-text" aria-hidden="true">
                  double_arrow
                </span>
              </div>
              <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-2.5 py-0.5">
                LEARNING HUB
              </span>
            </header>

            <div>
              <h2 className="font-title-md text-primary-text mb-1">Async/Await vs Promises in JS</h2>
              <p className="font-body-sm text-secondary-text">
                14 peer answers &amp; microtask queue examples
              </p>
            </div>

            <footer className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setRoute("learning-hub");
                  setSelectedQuestionId("q-1");
                }}
                className="font-body-sm font-medium text-primary-text hover:underline"
              >
                Join thread
              </button>
              <span className="material-symbols-outlined text-[18px] text-secondary-text" aria-hidden="true">
                chevron_right
              </span>
            </footer>
          </article>

          {/* Project Opportunities */}
          <article className="rounded-2xl bg-light-surface border border-border p-5 flex flex-col justify-between gap-4">
            <header>
              <h2 className="font-title-md text-primary-text">Project Teams</h2>
              <p className="font-label-sm text-secondary-text">3 open Bridgeon intern builds</p>
            </header>

            <button
              type="button"
              onClick={() => {
                setRoute("community");
                setCommunityTab("opportunities");
              }}
              className="rounded-xl bg-light-surface-subtle border border-dashed border-[#A9B9F7] p-5 flex flex-col items-center justify-center text-center gap-1.5 hover:bg-sidebar transition-colors"
            >
              <span className="material-symbols-outlined text-[24px] text-primary-text" aria-hidden="true">
                folder_code
              </span>
              <span className="font-body-sm font-medium text-primary-text">Explore open teams</span>
              <span className="font-label-sm text-secondary-text">React, .NET &amp; Flutter roles</span>
            </button>
          </article>
        </div>

        {/* Bottom Row: Pastel Recommendation Cards */}
        <section aria-labelledby="recommendations-heading" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 id="recommendations-heading" className="font-headline-md text-primary-text">
              Recommended for you
            </h2>
            <button
              type="button"
              onClick={() => setRoute("learning-hub")}
              className="font-body-sm font-medium text-primary-text hover:underline"
            >
              View all
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
            {/* Pink Card */}
            <button
              type="button"
              onClick={() => {
                setRoute("learning-hub");
                setSelectedQuestionId("q-3");
              }}
              className="text-left rounded-2xl bg-pink text-on-pink overflow-hidden flex flex-col justify-between transition-transform hover:-translate-y-0.5"
            >
              <SmartImage
                src={IMAGES.cardReact}
                alt="3D pastel React illustration"
                className="w-full h-32 object-cover"
                fallbackIcon="code"
              />
              <div className="p-5 flex flex-col gap-3 flex-1 justify-between w-full">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-title-md text-on-pink">React Hooks Pro</h3>
                    <p className="font-body-sm text-[#202124]">Custom hooks &amp; state patterns</p>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-[#202124]" aria-hidden="true">
                    more_vert
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5">
                    #react
                  </span>
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5">
                    #learning
                  </span>
                </div>
              </div>
            </button>

            {/* Lavender Card */}
            <button
              type="button"
              onClick={() => {
                setRoute("arena");
                setSelectedChallengeId("ch-sql");
                setArenaSubView("sql");
              }}
              className="text-left rounded-2xl bg-lavender text-on-lavender overflow-hidden flex flex-col justify-between transition-transform hover:-translate-y-0.5"
            >
              <SmartImage
                src={IMAGES.cardSql}
                alt="3D pastel SQL tablet illustration"
                className="w-full h-32 object-cover"
                fallbackIcon="database"
              />
              <div className="p-5 flex flex-col gap-3 flex-1 justify-between w-full">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-title-md text-on-lavender">SQL Query Arena</h3>
                    <p className="font-body-sm text-[#202124]">Window functions &amp; indexing</p>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-[#202124]" aria-hidden="true">
                    more_vert
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5">
                    #sql
                  </span>
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5">
                    #arena
                  </span>
                </div>
              </div>
            </button>

            {/* Yellow Card */}
            <button
              type="button"
              onClick={() => {
                setRoute("learning-hub");
                setSelectedQuestionId("q-2");
              }}
              className="text-left rounded-2xl bg-yellow text-on-yellow overflow-hidden flex flex-col justify-between transition-transform hover:-translate-y-0.5"
            >
              <SmartImage
                src={IMAGES.cardSystem}
                alt="3D pastel system design prism illustration"
                className="w-full h-32 object-cover"
                fallbackIcon="hub"
              />
              <div className="p-5 flex flex-col gap-3 flex-1 justify-between w-full">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-title-md text-on-yellow">System Design 101</h3>
                    <p className="font-body-sm text-[#202124]">Caching, queues &amp; API scale</p>
                  </div>
                  <span className="material-symbols-outlined text-[18px] text-[#202124]" aria-hidden="true">
                    more_vert
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5">
                    #system
                  </span>
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-2.5 py-0.5">
                    #career
                  </span>
                </div>
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Right-Side Panel (4 cols) */}
      <aside aria-label="Calendar and Bridgeon activity" className="xl:col-span-4 flex flex-col justify-between gap-5">
        {/* Compact Calendar Card */}
        <div className="rounded-2xl bg-light-surface border border-border p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => pushToast("Showing Bridgeon December 2026 schedule")}
              aria-label="Calendar view options"
              className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center text-primary-text hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                sort
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedDay(13)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 font-label-sm text-primary-text hover:bg-light-surface-subtle"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                calendar_today
              </span>
              <span>Dec 2026</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                expand_more
              </span>
            </button>
          </div>

          <div className="grid grid-cols-7 text-center gap-y-2 font-label-sm tabular-nums">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <span key={i} className="text-secondary-text py-1">
                {d}
              </span>
            ))}

            {calendarDays.map((item, idx) => {
              const isSelected = !item.muted && selectedDay === item.day;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={item.muted}
                  onClick={() => !item.muted && setSelectedDay(item.day)}
                  className={`w-7 h-7 mx-auto rounded-full inline-flex items-center justify-center transition-colors ${
                    item.muted
                      ? "text-secondary-text/60 cursor-default"
                      : isSelected
                        ? "bg-dark-card text-white font-semibold"
                        : item.event
                          ? "bg-dark-card/85 text-white hover:bg-dark-card"
                          : item.today
                            ? "border border-dark-card text-primary-text font-semibold"
                            : "text-primary-text hover:bg-light-surface-subtle"
                  }`}
                >
                  {item.day}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-label-sm text-primary-text flex items-center justify-between gap-2">
            <span className="truncate">
              Dec {selectedDay}: {CALENDAR_EVENTS[selectedDay] || "Open study & sprint block"}
            </span>
          </div>
        </div>

        {/* Upcoming Bridgeon Events */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-md text-primary-text">Upcoming Events</h2>
            <button
              type="button"
              onClick={() => setSelectedDay(15)}
              className="font-body-sm text-primary-text hover:underline"
            >
              View all
            </button>
          </div>

          <article className="rounded-2xl bg-light-surface border border-border p-5 flex flex-col gap-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="w-8 h-8 rounded-lg bg-mint text-on-mint inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  code_blocks
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEventChatOpen((v) => !v)}
                aria-label="Event options"
                className="text-secondary-text hover:text-primary-text"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  more_vert
                </span>
              </button>
            </div>

            <div>
              <h3 className="font-title-md text-primary-text">Bridgeon Code Jam</h3>
              <p className="font-body-sm text-secondary-text">Live DSA &amp; System Design • Dec 15</p>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
                <div className="h-full rounded-full bg-green transition-all" style={{ width: `${seatsPct}%` }} />
              </div>
              <div className="flex items-center justify-between font-label-sm tabular-nums">
                <span className="text-secondary-text">{seatsFilled} of 20 seats filled</span>
                <span className="text-primary-text">{seatsPct}%</span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={toggleJoinEvent}
                className={`flex-1 h-9 inline-flex items-center justify-center rounded-full px-4 font-body-sm transition-colors ${
                  state.joinedEvent
                    ? "bg-mint text-on-mint font-medium"
                    : "bg-dark-card text-white hover:bg-[#202124]"
                }`}
              >
                {state.joinedEvent ? "Joined ✓" : "Join session"}
              </button>
              <button
                type="button"
                onClick={toggleBookmarkEvent}
                aria-label="Bookmark event"
                className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors ${
                  state.bookmarkedEvent
                    ? "bg-yellow text-on-yellow"
                    : "bg-dark-card text-white hover:bg-[#202124]"
                }`}
              >
                <span
                  className="material-symbols-outlined text-[17px]"
                  style={state.bookmarkedEvent ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  bookmark
                </span>
              </button>
              <button
                type="button"
                onClick={() => setEventChatOpen((v) => !v)}
                aria-label="Open event chat"
                className="w-9 h-9 rounded-full bg-dark-card text-white inline-flex items-center justify-center hover:bg-[#202124] transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  chat_bubble
                </span>
              </button>
            </div>

            {eventChatOpen && (
              <div className="pt-2 border-t border-border flex flex-col gap-2">
                <div className="flex flex-col gap-1.5 max-h-28 overflow-y-auto">
                  {eventMessages.map((m, idx) => (
                    <div key={idx} className="rounded-lg bg-light-surface-subtle px-2.5 py-1.5 font-label-sm">
                      <span className="font-semibold text-primary-text">{m.author}: </span>
                      <span className="text-secondary-text">{m.text}</span>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!eventInput.trim()) return;
                    setEventMessages((prev) => [
                      ...prev,
                      { author: state.profile.name, text: eventInput.trim() },
                    ]);
                    setEventInput("");
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={eventInput}
                    onChange={(e) => setEventInput(e.target.value)}
                    placeholder="Message event chat..."
                    className="flex-1 rounded-full bg-light-surface-subtle border border-border px-3 py-1 font-label-sm text-primary-text focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-dark-card text-white px-3 py-1 font-label-sm"
                  >
                    Send
                  </button>
                </form>
              </div>
            )}
          </article>
        </div>

        {/* Community Activity & Recent Achievement */}
        <article className="rounded-2xl bg-light-surface border border-border p-5 flex flex-col gap-3.5">
          <div>
            <p className="font-headline-lg text-primary-text tabular-nums">1,350+</p>
            <p className="font-body-sm text-secondary-text">Active Bridgeon developers</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex -space-x-2">
              <SmartImage
                src={IMAGES.avatarDiya}
                alt="Diya Thomas"
                className="w-8 h-8 rounded-full object-cover border-2 border-workspace"
                fallbackText="DT"
              />
              <SmartImage
                src={IMAGES.avatarRohan}
                alt="Rohan Verma"
                className="w-8 h-8 rounded-full object-cover border-2 border-workspace"
                fallbackText="RV"
              />
              <SmartImage
                src={IMAGES.avatarMeera}
                alt="Meera Nair"
                className="w-8 h-8 rounded-full object-cover border-2 border-workspace"
                fallbackText="MN"
              />
            </div>
            <button
              type="button"
              onClick={() => setRoute("community")}
              className="rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text hover:bg-light-surface-subtle transition-colors"
            >
              Join
            </button>
          </div>
          <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
            <span className="font-label-sm text-secondary-text">Latest activity:</span>
            <span className="font-label-sm bg-soft-blue text-on-soft-blue rounded-full px-2.5 py-0.5">
              2 PRs merged today
            </span>
          </div>
        </article>
      </aside>
    </main>
  );
};
