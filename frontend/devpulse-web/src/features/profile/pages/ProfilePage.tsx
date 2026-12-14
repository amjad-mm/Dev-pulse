import React, { useState } from "react";
import { useDevPulse } from "@/app/providers/DevPulseContext";
import { SmartImage } from "@/shared/components/SmartImage";
import type { ProfileBadge } from "../types";

const HEATMAP_COLUMNS = [
  ["bg-workspace border border-border", "bg-mint", "bg-mint", "bg-workspace border border-border", "bg-green"],
  ["bg-mint", "bg-green", "bg-workspace border border-border", "bg-mint", "bg-mint"],
  ["bg-workspace border border-border", "bg-mint", "bg-green", "bg-green", "bg-mint"],
  ["bg-mint", "bg-workspace border border-border", "bg-mint", "bg-lavender", "bg-green"],
  ["bg-green", "bg-mint", "bg-green", "bg-mint", "bg-workspace border border-border"],
  ["bg-mint", "bg-green", "bg-green", "bg-workspace border border-border", "bg-mint"],
  ["bg-workspace border border-border", "bg-mint", "bg-mint", "bg-green", "bg-green"],
  ["bg-mint", "bg-green", "bg-lavender", "bg-mint", "bg-green"],
  ["bg-green", "bg-green", "bg-mint", "bg-green", "bg-mint"],
  ["bg-mint", "bg-green", "bg-green", "bg-mint", "bg-green"],
  ["bg-green", "bg-mint", "bg-green", "bg-green", "bg-green"],
  ["bg-green", "bg-green", "bg-mint", "bg-green", "bg-green"],
];

const BADGE_PILL: Record<ProfileBadge["tone"], string> = {
  yellow: "bg-yellow text-on-yellow",
  mint: "bg-mint text-on-mint",
  lavender: "bg-lavender text-on-lavender",
  pink: "bg-pink text-on-pink",
};

const BADGE_CARD: Record<ProfileBadge["tone"], string> = {
  yellow: "bg-yellow/60",
  mint: "bg-mint/60",
  lavender: "bg-lavender/60",
  pink: "bg-pink/60",
};

export const ProfileView: React.FC = () => {
  const {
    state,
    setRoute,
    setCommunityTab,
    setCareerTab,
    toggleBadgePlacement,
    updateProfile,
    pushToast,
  } = useDevPulse();

  const [editOpen, setEditOpen] = useState(false);
  const [nameInput, setNameInput] = useState(state.profile.name);
  const [bioInput, setBioInput] = useState(state.profile.bio);
  const [locationInput, setLocationInput] = useState(state.profile.location);
  const [githubInput, setGithubInput] = useState(state.profile.github);
  const [linkedinInput, setLinkedinInput] = useState(state.profile.linkedin);

  const placedBadges = state.badges.filter((b) => b.placed);

  return (
    <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Identity Hero Card */}
      <section className="rounded-2xl border border-border bg-light-surface p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <SmartImage
            src={state.profile.avatar}
            alt={state.profile.name}
            className="w-20 h-20 rounded-full object-cover border-2 border-lavender shrink-0"
            fallbackText="AM"
          />
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-headline-lg text-primary-text">{state.profile.name}</h1>
              <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                {state.profile.batch}
              </span>
              <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-2.5 py-0.5">
                {state.profile.track}
              </span>
            </div>
            <p className="font-body-md text-secondary-text max-w-2xl">{state.profile.bio}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => pushToast(`Copied ${state.profile.github}`)}
                className="inline-flex items-center gap-1 rounded-full bg-light-surface-subtle border border-border px-3 py-1 font-label-sm text-primary-text hover:bg-sidebar"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  code
                </span>
                {state.profile.github}
              </button>
              <button
                type="button"
                onClick={() => pushToast(`Copied ${state.profile.linkedin}`)}
                className="inline-flex items-center gap-1 rounded-full bg-light-surface-subtle border border-border px-3 py-1 font-label-sm text-primary-text hover:bg-sidebar"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  link
                </span>
                {state.profile.linkedin}
              </button>
              <span className="inline-flex items-center gap-1 rounded-full bg-light-surface-subtle border border-border px-3 py-1 font-label-sm text-secondary-text">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  location_on
                </span>
                {state.profile.location}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="font-label-sm text-secondary-text mr-1">Placed badges:</span>
              {placedBadges.map((b) => (
                <span
                  key={b.id}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-label-sm ${BADGE_PILL[b.tone]}`}
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    {b.icon}
                  </span>
                  {b.title}
                </span>
              ))}
              <a
                href="#badge-showcase"
                className="font-label-sm text-primary-text underline ml-1"
              >
                Place badges
              </a>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-5 font-body-sm hover:bg-[#202124]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              edit
            </span>
            <span>Edit Profile</span>
          </button>
        </div>
      </section>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-border bg-lavender/40 p-4">
          <span className="font-label-sm text-secondary-text">Arena XP</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {state.profile.xp.toLocaleString()}
          </p>
          <span className="font-label-sm text-primary-text">Rank #{state.profile.rank} in Batch B24</span>
        </div>
        <div className="rounded-2xl border border-border bg-yellow/50 p-4">
          <span className="font-label-sm text-secondary-text">Current Streak</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {state.profile.streakDays}d
          </p>
          <span className="font-label-sm text-primary-text">Top 5% consistency</span>
        </div>
        <div className="rounded-2xl border border-border bg-mint/50 p-4">
          <span className="font-label-sm text-secondary-text">Challenges Solved</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {state.profile.challengesSolved}
          </p>
          <span className="font-label-sm text-primary-text">38 Arena • 8 Q&amp;A accepted</span>
        </div>
        <div className="rounded-2xl border border-border bg-soft-blue/50 p-4">
          <span className="font-label-sm text-secondary-text">Team Projects</span>
          <p className="font-stat-lg text-primary-text tabular-nums mt-1">
            {state.projects.filter((p) => p.isMine || p.joined).length}
          </p>
          <span className="font-label-sm text-primary-text">12 PRs merged</span>
        </div>
      </div>

      {/* Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 flex flex-col gap-5">
          {/* Streak & Activity Graph */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Activity &amp; Streak Graph</h2>
                <p className="font-body-sm text-secondary-text">
                  184 coding sessions, Arena solves &amp; Q&amp;As in the last 12 weeks
                </p>
              </div>
              <span className="font-label-sm bg-yellow text-on-yellow rounded-full px-3 py-1 tabular-nums">
                {state.profile.streakDays}d Current • {state.profile.bestStreakDays}d Best
              </span>
            </div>

            <div className="rounded-xl border border-border bg-light-surface-subtle p-3.5 flex flex-col gap-2">
              <div className="grid grid-cols-12 gap-1.5" aria-label="12-week activity heatmap">
                {HEATMAP_COLUMNS.map((col, cIdx) => (
                  <div key={cIdx} className="flex flex-col gap-1.5">
                    {col.map((cellClass, rIdx) => (
                      <span key={rIdx} className={`h-3 rounded-sm ${cellClass}`} />
                    ))}
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="font-label-sm text-secondary-text">12 weeks ago</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-label-sm text-secondary-text">Less</span>
                  <span className="w-3 h-3 rounded-sm bg-workspace border border-border" />
                  <span className="w-3 h-3 rounded-sm bg-mint" />
                  <span className="w-3 h-3 rounded-sm bg-green" />
                  <span className="font-label-sm text-secondary-text">More</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-title-md text-primary-text">Weekly XP &amp; Coding Trend</span>
                <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5 tabular-nums">
                  +240 XP this week
                </span>
              </div>
              <svg viewBox="0 0 560 96" className="w-full h-24" role="img" aria-label="Weekly XP trend graph from Monday to Sunday">
                <line x1="20" y1="74" x2="540" y2="74" stroke="#ECECF2" strokeWidth="1" />
                <line x1="20" y1="42" x2="540" y2="42" stroke="#ECECF2" strokeWidth="1" strokeDasharray="4 4" />
                <path
                  d="M40 64 L120 48 L200 54 L280 32 L360 38 L440 20 L520 14 L520 74 L40 74 Z"
                  fill="#C7F2DF"
                  opacity="0.55"
                />
                <path
                  d="M40 64 L120 48 L200 54 L280 32 L360 38 L440 20 L520 14"
                  fill="none"
                  stroke="#29C99A"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {[
                  [40, 64],
                  [120, 48],
                  [200, 54],
                  [280, 32],
                  [360, 38],
                  [440, 20],
                ].map(([cx, cy], idx) => (
                  <circle key={idx} cx={cx} cy={cy} r="3.5" fill="#080808" />
                ))}
                <circle cx="520" cy="14" r="4" fill="#29C99A" stroke="#080808" strokeWidth="1.5" />
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day, idx) => (
                  <text
                    key={day}
                    x={40 + idx * 80}
                    y={90}
                    textAnchor="middle"
                    fill={idx === 6 ? "#202124" : "#646470"}
                    fontSize="10"
                    fontWeight={idx === 6 ? "600" : "400"}
                  >
                    {day}
                  </text>
                ))}
              </svg>
            </div>
          </section>

          {/* Verified Skills */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Verified Skills &amp; Stack</h2>
              <span className="font-label-sm text-secondary-text tabular-nums">
                {state.profile.codingHours}h logged
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {[
                { name: "React & TypeScript", pct: 68, bar: "bg-green" },
                { name: "ASP.NET Core Web APIs", pct: 45, bar: "bg-[#A9B9F7]" },
                { name: "PostgreSQL & Data Modeling", pct: 32, bar: "bg-yellow" },
              ].map((skill) => (
                <div key={skill.name}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-body-sm text-primary-text">{skill.name}</span>
                    <span className="font-body-sm text-primary-text tabular-nums">{skill.pct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
                    <div className={`h-full rounded-full ${skill.bar}`} style={{ width: `${skill.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {["Tailwind CSS", "REST APIs", "Git & GitHub", "Entity Framework"].map((t) => (
                <span
                  key={t}
                  className="font-label-sm bg-light-surface-subtle border border-border rounded-full px-3 py-1 text-primary-text"
                >
                  {t}
                </span>
              ))}
            </div>
          </section>

          {/* Featured Projects */}
          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Featured Projects</h2>
              <button
                type="button"
                onClick={() => {
                  setRoute("community");
                  setCommunityTab("my-projects");
                }}
                className="font-body-sm text-primary-text underline"
              >
                View all
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <article className="rounded-xl border border-border bg-light-surface-subtle p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-title-md text-primary-text">SkillTrack Attendance</h3>
                    <span className="font-label-sm bg-mint text-on-mint rounded-full px-2 py-0.5">
                      Lead UI
                    </span>
                  </div>
                  <p className="font-body-sm text-secondary-text">
                    Real-time cohort attendance tracker with role-based mentor dashboards.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="font-label-sm bg-light-surface border border-border rounded-full px-2.5 py-0.5 text-primary-text">
                    React
                  </span>
                  <span className="font-label-sm bg-light-surface border border-border rounded-full px-2.5 py-0.5 text-primary-text">
                    .NET 8
                  </span>
                </div>
              </article>

              <article className="rounded-xl border border-border bg-light-surface-subtle p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-title-md text-primary-text">MockInterview AI</h3>
                    <span className="font-label-sm bg-lavender text-on-lavender rounded-full px-2 py-0.5">
                      Contributor
                    </span>
                  </div>
                  <p className="font-body-sm text-secondary-text">
                    Peer-reviewed technical interview practice prompts with timer feedback.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="font-label-sm bg-light-surface border border-border rounded-full px-2.5 py-0.5 text-primary-text">
                    TypeScript
                  </span>
                  <span className="font-label-sm bg-light-surface border border-border rounded-full px-2.5 py-0.5 text-primary-text">
                    PostgreSQL
                  </span>
                </div>
              </article>
            </div>
          </section>
        </div>

        {/* Right Column: Badges & Placement + Saved Resume */}
        <aside className="xl:col-span-5 flex flex-col gap-5">
          <section id="badge-showcase" className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Badges &amp; Placement</h2>
                <p className="font-body-sm text-secondary-text">
                  Choose up to 3 earned badges to display on your profile
                </p>
              </div>
              <span className="font-label-sm bg-light-surface-subtle border border-border rounded-full px-2.5 py-0.5 text-primary-text tabular-nums shrink-0">
                {placedBadges.length} / 3 Placed
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {state.badges.map((badge) => (
                <div
                  key={badge.id}
                  className={`rounded-xl p-3 flex flex-col justify-between gap-2.5 ${BADGE_CARD[badge.tone]}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-[20px] text-[#202124]" aria-hidden="true">
                      {badge.icon}
                    </span>
                    <div>
                      <p className="font-body-sm font-medium text-[#202124]">{badge.title}</p>
                      <p className="font-label-sm text-[#646470]">{badge.subtitle}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleBadgePlacement(badge.id)}
                    className={`w-full rounded-full py-1 px-2.5 font-label-sm transition-colors ${
                      badge.placed
                        ? "bg-dark-card text-white"
                        : "bg-white border border-[#ECECF2] text-[#202124] hover:bg-[#F6F6FB]"
                    }`}
                  >
                    {badge.placed ? "Placed on Profile" : "Place on Profile"}
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-border flex flex-col gap-2.5">
              <span className="font-title-md text-primary-text">Next Badges to Earn</span>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-body-sm text-primary-text">Code Mentor (Accepted Answers)</span>
                  <span className="font-label-sm text-secondary-text tabular-nums">8 / 10</span>
                </div>
                <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
                  <div className="h-full rounded-full bg-green w-[80%]" />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-body-sm text-primary-text">30-Day Arena Streak</span>
                  <span className="font-label-sm text-secondary-text tabular-nums">
                    {state.profile.streakDays} / 30 days
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#A9B9F7]"
                    style={{ width: `${Math.min(100, Math.round((state.profile.streakDays / 30) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3">
            <h2 className="font-headline-md text-primary-text">Saved Resume</h2>
            <div className="rounded-xl bg-light-surface-subtle border border-border p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined text-[20px] text-primary-text shrink-0" aria-hidden="true">
                  description
                </span>
                <div className="min-w-0">
                  <p className="font-body-sm text-primary-text truncate">
                    {state.profile.resumeFileName}
                  </p>
                  <p className="font-label-sm text-secondary-text">
                    {state.profile.resumeUpdated}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRoute("career-hub");
                  setCareerTab("resume-analyzer");
                }}
                className="rounded-full bg-dark-card text-white px-3 py-1 font-label-sm shrink-0 hover:opacity-90"
              >
                Analyze
              </button>
            </div>
          </section>
        </aside>
      </div>

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateProfile({
                name: nameInput.trim() || state.profile.name,
                bio: bioInput.trim() || state.profile.bio,
                location: locationInput.trim() || state.profile.location,
                github: githubInput.trim() || state.profile.github,
                linkedin: linkedinInput.trim() || state.profile.linkedin,
              });
              setEditOpen(false);
            }}
            className="w-full max-w-lg rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Edit Developer Profile</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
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
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Full name"
                className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text"
              />
              <textarea
                rows={3}
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                placeholder="Developer bio"
                className="rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text"
              />
              <input
                type="text"
                value={locationInput}
                onChange={(e) => setLocationInput(e.target.value)}
                placeholder="Location"
                className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={githubInput}
                  onChange={(e) => setGithubInput(e.target.value)}
                  placeholder="GitHub"
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text"
                />
                <input
                  type="text"
                  value={linkedinInput}
                  onChange={(e) => setLinkedinInput(e.target.value)}
                  placeholder="LinkedIn"
                  className="rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text"
              >
                Cancel
              </button>
              <button type="submit" className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
