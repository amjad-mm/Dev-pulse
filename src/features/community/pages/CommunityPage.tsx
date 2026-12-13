import React, { useMemo, useState } from "react";
import { useDevPulse } from "@/app/providers/DevPulseContext";
import { IMAGES } from "@/shared/data/seedData";
import { SmartImage } from "@/shared/components/SmartImage";
import type { CommunityPost, StudentProject } from "../types";

const POST_TAG_CLASS: Record<CommunityPost["tagTone"], string> = {
  pink: "bg-pink text-on-pink",
  lavender: "bg-lavender text-on-lavender",
  mint: "bg-mint text-on-mint",
  yellow: "bg-yellow text-on-yellow",
  "soft-blue": "bg-soft-blue text-on-soft-blue",
};

const STACK_TAG_CLASS: Record<StudentProject["stack"][number]["tone"], string> = {
  pink: "bg-pink text-on-pink",
  lavender: "bg-lavender text-on-lavender",
  "soft-blue": "bg-soft-blue text-on-soft-blue",
  yellow: "bg-yellow text-on-yellow",
  mint: "bg-mint text-on-mint",
};

export const CommunityView: React.FC = () => {
  const {
    state,
    communityTab,
    setCommunityTab,
    togglePostLike,
    togglePostBookmark,
    addPost,
    addPostComment,
    toggleJoinProject,
    createProject,
  } = useDevPulse();

  const [tagFilter, setTagFilter] = useState<string>("all");
  const [projectSearch, setProjectSearch] = useState("");
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState("");

  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [postTitle, setPostTitle] = useState("");
  const [postTag, setPostTag] = useState("Show & Tell");
  const [postBody, setPostBody] = useState("");
  const [postCode, setPostCode] = useState("");

  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [projTitle, setProjTitle] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projRoles, setProjRoles] = useState("Frontend, Backend");
  const [projDuration, setProjDuration] = useState("4 weeks");
  const [projStack, setProjStack] = useState("React");

  const filteredPosts = useMemo(() => {
    if (tagFilter === "all") return state.posts;
    return state.posts.filter((p) => p.tag.toLowerCase().includes(tagFilter.toLowerCase()));
  }, [state.posts, tagFilter]);

  const openOpportunities = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return state.projects.filter((p) => {
      if (p.isMine && p.openRolesCount === 0) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.stack.some((s) => s.label.toLowerCase().includes(q))
      );
    });
  }, [state.projects, projectSearch]);

  const myProjects = useMemo(
    () => state.projects.filter((p) => p.isMine || p.joined),
    [state.projects]
  );

  const activePost = state.posts.find((p) => p.id === activePostId) || null;
  const activeProject = state.projects.find((p) => p.id === activeProjectId) || null;

  return (
    <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-primary-text">
            {communityTab === "opportunities"
              ? "Project Opportunities"
              : communityTab === "my-projects"
                ? "My Projects"
                : "Bridgeon Community"}
          </h1>
          <p className="font-body-sm text-secondary-text">
            {communityTab === "opportunities"
              ? "Join active Bridgeon student teams to ship real portfolio products."
              : communityTab === "my-projects"
                ? "Track your active cohort builds, repositories, and sprint progress."
                : "Share build logs, show off demos, and team up with fellow developers."}
          </p>
        </div>

        {communityTab === "feed" ? (
          <button
            type="button"
            onClick={() => setCreatePostOpen(true)}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-5 font-body-sm hover:bg-[#202124] shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              edit_square
            </span>
            <span>Create Post</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCreateProjectOpen(true)}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-5 font-body-sm hover:bg-[#202124] shrink-0"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              add
            </span>
            <span>Pitch Project</span>
          </button>
        )}
      </div>

      {/* Sub-Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <nav aria-label="Community sections" className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "feed", label: "Community Feed" },
              { id: "opportunities", label: "Project Opportunities" },
              { id: "my-projects", label: `My Projects (${myProjects.length})` },
            ] as const
          ).map((tab) => {
            const active = communityTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setCommunityTab(tab.id)}
                className={`rounded-full px-4 py-1.5 font-label-sm transition-colors ${
                  active
                    ? "bg-dark-card text-white"
                    : "bg-light-surface text-secondary-text border border-border hover:text-primary-text"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {communityTab === "feed" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "All", value: "all", cls: "bg-light-surface-subtle text-primary-text border border-border" },
              { label: "React", value: "React", cls: "bg-pink text-on-pink" },
              { label: ".NET", value: ".NET", cls: "bg-lavender text-on-lavender" },
              { label: "Show & Tell", value: "Show & Tell", cls: "bg-mint text-on-mint" },
              { label: "Career Tips", value: "Career Tips", cls: "bg-yellow text-on-yellow" },
            ].map((chip) => {
              const active = tagFilter === chip.value;
              return (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setTagFilter(chip.value)}
                  className={`font-label-sm rounded-full px-3 py-1 transition-colors ${
                    active ? "bg-dark-card text-white" : chip.cls
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        ) : (
          <label className="relative flex items-center w-full sm:w-64">
            <span className="sr-only">Search open student projects</span>
            <span
              className="material-symbols-outlined text-[17px] text-secondary-text absolute left-3 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder="Search open student projects..."
              className="w-full rounded-full bg-light-surface-subtle border border-border pl-9 pr-3.5 py-1.5 font-body-sm text-primary-text focus:outline-none focus:ring-2 focus:ring-lavender"
            />
          </label>
        )}
      </div>

      {/* Tab 1: Community Feed */}
      {communityTab === "feed" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8 flex flex-col gap-4">
            {filteredPosts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
                <p className="font-title-md text-primary-text">No posts for this tag yet</p>
                <button
                  type="button"
                  onClick={() => setTagFilter("all")}
                  className="mt-2 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
                >
                  Show All Posts
                </button>
              </div>
            ) : (
              filteredPosts.map((post) => (
                <article
                  key={post.id}
                  className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-3"
                >
                  <header className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <SmartImage
                        src={post.authorAvatar}
                        alt={post.author}
                        className="w-9 h-9 rounded-full object-cover border border-border"
                        fallbackText={post.author.slice(0, 2)}
                      />
                      <div>
                        <p className="font-title-md text-primary-text">{post.author}</p>
                        <p className="font-label-sm text-secondary-text">{post.authorMeta}</p>
                      </div>
                    </div>
                    <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${POST_TAG_CLASS[post.tagTone]}`}>
                      {post.tag}
                    </span>
                  </header>

                  <button
                    type="button"
                    onClick={() => setActivePostId(post.id)}
                    className="text-left hover:underline"
                  >
                    <h2 className="font-headline-md text-primary-text">{post.title}</h2>
                  </button>
                  <p className="font-body-md text-primary-text text-pretty">{post.body}</p>

                  {post.code && (
                    <div className="rounded-xl bg-dark-card text-white p-3.5 overflow-x-auto">
                      <pre className="font-code text-xs">
                        <code>{post.code}</code>
                      </pre>
                    </div>
                  )}

                  {post.image && (
                    <SmartImage
                      src={post.image}
                      alt={post.imageAlt || post.title}
                      className="w-full h-44 object-cover rounded-xl border border-border"
                      fallbackIcon="database"
                    />
                  )}

                  <footer className="flex items-center justify-between pt-2 border-t border-border">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => togglePostLike(post.id)}
                        className={`inline-flex items-center gap-1.5 font-label-sm hover:underline tabular-nums ${
                          post.likedByMe ? "text-[#DC2626] font-semibold" : "text-primary-text"
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-[16px]"
                          style={post.likedByMe ? { fontVariationSettings: "'FILL' 1" } : undefined}
                          aria-hidden="true"
                        >
                          favorite
                        </span>
                        {post.likes} likes
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePostId(post.id)}
                        className="inline-flex items-center gap-1.5 font-label-sm text-primary-text hover:underline tabular-nums"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          chat_bubble
                        </span>
                        {post.comments.length} comments
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePostBookmark(post.id)}
                      aria-label="Bookmark post"
                      className={post.bookmarked ? "text-primary-text" : "text-secondary-text hover:text-primary-text"}
                    >
                      <span
                        className="material-symbols-outlined text-[18px]"
                        style={post.bookmarked ? { fontVariationSettings: "'FILL' 1" } : undefined}
                        aria-hidden="true"
                      >
                        bookmark
                      </span>
                    </button>
                  </footer>
                </article>
              ))
            )}
          </div>

          <aside className="xl:col-span-4 flex flex-col gap-4">
            <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
              <h2 className="font-headline-md text-primary-text">Trending discussions</h2>
              <div className="flex flex-col gap-3 divide-y divide-border">
                {[
                  { title: "Mock interview prep: System design vs DSA focus", meta: "32 replies • Career" },
                  { title: "Best VS Code extensions for .NET + React monorepos", meta: "24 replies • Tooling" },
                  { title: "Deploying student side projects for free in 2026", meta: "18 replies • DevOps" },
                ].map((d, idx) => (
                  <button
                    key={d.title}
                    type="button"
                    onClick={() => setActivePostId(state.posts[0]?.id || null)}
                    className={`${idx === 0 ? "pt-1" : "pt-3"} flex flex-col gap-1 text-left hover:underline`}
                  >
                    <span className="font-body-sm text-primary-text">{d.title}</span>
                    <span className="font-label-sm text-secondary-text">{d.meta}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-light-surface p-4 flex flex-col gap-3">
              <h2 className="font-headline-md text-primary-text">Popular contributors</h2>
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between rounded-xl bg-light-surface-subtle px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <SmartImage
                      src={IMAGES.avatarDiya}
                      alt="Diya Thomas"
                      className="w-8 h-8 rounded-full object-cover"
                      fallbackText="DT"
                    />
                    <div>
                      <p className="font-body-sm text-primary-text">Diya Thomas</p>
                      <p className="font-label-sm text-secondary-text">28 posts</p>
                    </div>
                  </div>
                  <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                    Top Helper
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-light-surface-subtle px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <SmartImage
                      src={IMAGES.avatarMeera}
                      alt="Meera Nair"
                      className="w-8 h-8 rounded-full object-cover"
                      fallbackText="MN"
                    />
                    <div>
                      <p className="font-body-sm text-primary-text">Meera Nair</p>
                      <p className="font-label-sm text-secondary-text">21 posts</p>
                    </div>
                  </div>
                  <span className="font-label-sm bg-pink text-on-pink rounded-full px-2.5 py-0.5">
                    UI Mentor
                  </span>
                </div>
              </div>
            </section>

            <article className="rounded-2xl bg-soft-blue text-on-soft-blue p-4 flex flex-col gap-2.5">
              <h2 className="font-title-md text-on-soft-blue">Looking for a team?</h2>
              <p className="font-body-sm text-[#202124]">
                Bridgeon intern projects are actively recruiting frontend, backend, and UI roles.
              </p>
              <button
                type="button"
                onClick={() => setCommunityTab("opportunities")}
                className="h-9 inline-flex items-center justify-center rounded-full bg-dark-card text-white px-4 font-body-sm hover:bg-[#202124]"
              >
                Browse Open Projects
              </button>
            </article>
          </aside>
        </div>
      )}

      {/* Tab 2: Project Opportunities */}
      {communityTab === "opportunities" && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
          {openOpportunities.map((proj) => (
            <article
              key={proj.id}
              className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-label-sm rounded-full px-2.5 py-0.5 ${
                      proj.statusTone === "yellow"
                        ? "bg-yellow text-on-yellow"
                        : proj.statusTone === "lavender"
                          ? "bg-lavender text-on-lavender"
                          : "bg-mint text-on-mint"
                    }`}
                  >
                    {proj.openRolesCount} open {proj.openRolesCount === 1 ? "role" : "roles"}
                  </span>
                  <span className="font-label-sm text-secondary-text">{proj.duration}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveProjectId(proj.id)}
                  className="text-left hover:underline"
                >
                  <h2 className="font-title-md text-primary-text">{proj.title}</h2>
                </button>
                <p className="font-body-sm text-secondary-text">{proj.description}</p>
                <div className="flex flex-wrap gap-1.5">
                  {proj.stack.map((s) => (
                    <span
                      key={s.label}
                      className={`font-label-sm rounded-full px-2.5 py-0.5 ${STACK_TAG_CLASS[s.tone]}`}
                    >
                      {s.label}
                    </span>
                  ))}
                </div>
                <p className="font-label-sm text-primary-text">{proj.rolesText}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-border">
                <div className="flex items-center gap-2">
                  <SmartImage
                    src={proj.leadAvatar}
                    alt={proj.leadName}
                    className="w-7 h-7 rounded-full object-cover"
                    fallbackText={proj.leadName.slice(0, 2)}
                  />
                  <span className="font-label-sm text-primary-text">{proj.leadName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleJoinProject(proj.id)}
                  className={`h-9 inline-flex items-center justify-center rounded-full px-4 font-body-sm transition-colors ${
                    proj.joined
                      ? "bg-mint text-on-mint font-medium"
                      : "bg-dark-card text-white hover:bg-[#202124]"
                  }`}
                >
                  {proj.joined ? "Joined ✓" : "Join Project"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Tab 3: My Projects */}
      {communityTab === "my-projects" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {myProjects.map((proj) => (
            <article
              key={proj.id}
              className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="font-title-md text-primary-text">{proj.title}</h2>
                  <span className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5">
                    {proj.duration}
                  </span>
                </div>
                <p className="font-body-sm text-secondary-text">{proj.description}</p>
                <p className="font-label-sm text-primary-text">{proj.rolesText}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {proj.stack.map((s) => (
                    <span
                      key={s.label}
                      className={`font-label-sm rounded-full px-2.5 py-0.5 ${STACK_TAG_CLASS[s.tone]}`}
                    >
                      {s.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-3 border-t border-border">
                <div className="flex items-center justify-between font-label-sm">
                  <span className="text-secondary-text">Milestone completion</span>
                  <span className="text-primary-text tabular-nums">{proj.progress ?? 25}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden">
                  <div
                    className="h-full rounded-full bg-green"
                    style={{ width: `${proj.progress ?? 25}%` }}
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Post Detail Modal */}
      {activePost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${POST_TAG_CLASS[activePost.tagTone]}`}>
                {activePost.tag}
              </span>
              <button
                type="button"
                onClick={() => setActivePostId(null)}
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <h2 className="font-headline-md text-primary-text">{activePost.title}</h2>
            <p className="font-body-md text-primary-text">{activePost.body}</p>
            {activePost.code && (
              <div className="rounded-xl bg-dark-card text-white p-3.5 overflow-x-auto">
                <pre className="font-code text-xs">
                  <code>{activePost.code}</code>
                </pre>
              </div>
            )}

            <div className="pt-3 border-t border-border flex flex-col gap-2.5">
              <h3 className="font-title-md text-primary-text">
                Comments ({activePost.comments.length})
              </h3>
              {activePost.comments.map((c) => (
                <div key={c.id} className="rounded-xl bg-light-surface-subtle p-3 flex gap-2.5">
                  <SmartImage
                    src={c.authorAvatar}
                    alt={c.author}
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                    fallbackText={c.author.slice(0, 2)}
                  />
                  <div>
                    <p className="font-label-sm text-primary-text font-semibold">
                      {c.author} <span className="font-normal text-secondary-text">• {c.timeAgo}</span>
                    </p>
                    <p className="font-body-sm text-primary-text mt-0.5">{c.text}</p>
                  </div>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentInput.trim()) return;
                  addPostComment(activePost.id, commentInput.trim());
                  setCommentInput("");
                }}
                className="flex gap-2 pt-1"
              >
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Write a peer comment..."
                  className="flex-1 rounded-full bg-light-surface-subtle border border-border px-4 py-1.5 font-body-sm text-primary-text focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-full bg-dark-card text-white px-4 py-1.5 font-body-sm"
                >
                  Reply
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Project Details Modal */}
      {activeProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">{activeProject.title}</h2>
              <button
                type="button"
                onClick={() => setActiveProjectId(null)}
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <p className="font-body-sm text-secondary-text">{activeProject.description}</p>
            <div className="rounded-xl bg-light-surface-subtle border border-border p-3.5 flex flex-col gap-1">
              <span className="font-label-sm text-secondary-text">Project Lead</span>
              <span className="font-body-sm font-medium text-primary-text">
                {activeProject.leadName} • {activeProject.duration}
              </span>
              <span className="font-label-sm text-primary-text mt-1">{activeProject.rolesText}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                toggleJoinProject(activeProject.id);
                setActiveProjectId(null);
              }}
              className="h-10 rounded-full bg-dark-card text-white font-body-sm hover:opacity-90"
            >
              {activeProject.joined ? "Leave Team" : "Confirm & Join Team"}
            </button>
          </div>
        </div>
      )}

      {/* Create Post Modal */}
      {createPostOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!postTitle.trim() || !postBody.trim()) return;
              addPost({
                title: postTitle.trim(),
                tag: postTag,
                body: postBody.trim(),
                code: postCode.trim() || undefined,
              });
              setCreatePostOpen(false);
              setPostTitle("");
              setPostBody("");
              setPostCode("");
            }}
            className="w-full max-w-lg rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Share Build Log or Demo</h2>
              <button
                type="button"
                onClick={() => setCreatePostOpen(false)}
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <input
              type="text"
              required
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder="Headline..."
              className="w-full rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text"
            />
            <select
              value={postTag}
              onChange={(e) => setPostTag(e.target.value)}
              className="w-full rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text"
            >
              <option value="Show & Tell">Show &amp; Tell</option>
              <option value="React">React</option>
              <option value=".NET & SQL">.NET &amp; SQL</option>
              <option value="Career Tips">Career Tips</option>
            </select>
            <textarea
              rows={3}
              required
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder="What did you build or learn?"
              className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text"
            />
            <textarea
              rows={3}
              value={postCode}
              onChange={(e) => setPostCode(e.target.value)}
              placeholder="Optional code snippet..."
              className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-code text-xs text-primary-text"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatePostOpen(false)}
                className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text"
              >
                Cancel
              </button>
              <button type="submit" className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm">
                Publish Post
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Pitch Project Modal */}
      {createProjectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!projTitle.trim() || !projDesc.trim()) return;
              createProject({
                title: projTitle.trim(),
                description: projDesc.trim(),
                rolesText: projRoles,
                duration: projDuration,
                stackLabel: projStack,
              });
              setCreateProjectOpen(false);
              setProjTitle("");
              setProjDesc("");
            }}
            className="w-full max-w-lg rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-primary-text">Pitch a Student Team Project</h2>
              <button
                type="button"
                onClick={() => setCreateProjectOpen(false)}
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <input
              type="text"
              required
              value={projTitle}
              onChange={(e) => setProjTitle(e.target.value)}
              placeholder="Project title"
              className="w-full rounded-xl bg-light-surface-subtle border border-border px-3.5 py-2 font-body-sm text-primary-text"
            />
            <textarea
              rows={3}
              required
              value={projDesc}
              onChange={(e) => setProjDesc(e.target.value)}
              placeholder="Short project summary..."
              className="w-full rounded-xl bg-light-surface-subtle border border-border p-3 font-body-sm text-primary-text"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={projStack}
                onChange={(e) => setProjStack(e.target.value)}
                placeholder="Primary stack"
                className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-body-sm text-primary-text"
              />
              <input
                type="text"
                value={projRoles}
                onChange={(e) => setProjRoles(e.target.value)}
                placeholder="Open roles"
                className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-body-sm text-primary-text"
              />
              <input
                type="text"
                value={projDuration}
                onChange={(e) => setProjDuration(e.target.value)}
                placeholder="Duration"
                className="rounded-xl bg-light-surface-subtle border border-border px-3 py-2 font-body-sm text-primary-text"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateProjectOpen(false)}
                className="h-9 rounded-full border border-border px-4 font-body-sm text-primary-text"
              >
                Cancel
              </button>
              <button type="submit" className="h-9 rounded-full bg-dark-card text-white px-5 font-body-sm">
                Publish Pitch
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
