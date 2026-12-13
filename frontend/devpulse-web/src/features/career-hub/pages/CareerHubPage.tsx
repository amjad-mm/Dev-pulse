import React, { useMemo, useState } from "react";
import { useDevPulse } from "@/app/providers/DevPulseContext";
import type { JobApplication, JobListing } from "../types";

const AVATAR_TONE: Record<JobListing["avatarTone"], string> = {
  lavender: "bg-lavender text-on-lavender",
  "soft-blue": "bg-soft-blue text-on-soft-blue",
  pink: "bg-pink text-on-pink",
  yellow: "bg-yellow text-on-yellow",
  mint: "bg-mint text-on-mint",
};

const TYPE_TONE: Record<JobListing["typeTone"], string> = {
  mint: "bg-mint text-on-mint",
  "soft-blue": "bg-soft-blue text-on-soft-blue",
  lavender: "bg-lavender text-on-lavender",
};

const STAGE_CLASS: Record<JobApplication["stage"], string> = {
  Applied: "bg-light-surface-subtle text-primary-text border border-border",
  Shortlisted: "bg-soft-blue text-on-soft-blue",
  Interview: "bg-lavender text-on-lavender",
  Offer: "bg-mint text-on-mint",
};

interface ResumeAnalysisResult {
  matchScore: number;
  summary: string;
  matchedSkills: string[];
  missingSkills: string[];
  actionItems: string[];
}

export const CareerHubView: React.FC = () => {
  const {
    state,
    careerTab,
    setCareerTab,
    toggleSaveJob,
    applyToJob,
    updateApplicationStage,
  } = useDevPulse();

  const [roleFilter, setRoleFilter] = useState<
    "all" | "internships" | "full-time" | "remote" | "react-dotnet"
  >("all");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  // Resume Analyzer state
  const [resumeText, setResumeText] = useState(state.profile.resumeText);
  const [targetRoleId, setTargetRoleId] = useState(state.jobs[0]?.id || "job-1");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<ResumeAnalysisResult | null>(null);

  const filteredJobs = useMemo(() => {
    return state.jobs.filter((job) => {
      if (roleFilter === "internships") return job.type === "Internship" || job.type === "Trainee";
      if (roleFilter === "full-time") return job.type === "Full-Time";
      if (roleFilter === "remote") return job.remote;
      if (roleFilter === "react-dotnet") {
        return job.skills.some((s) => ["React", ".NET 8", "TypeScript", "Tailwind"].includes(s));
      }
      return true;
    });
  }, [state.jobs, roleFilter]);

  const savedCount = state.jobs.filter((j) => j.saved).length;
  const selectedJob = state.jobs.find((j) => j.id === selectedJobId) || null;
  const targetJob = state.jobs.find((j) => j.id === targetRoleId) || state.jobs[0];

  const handleAnalyzeResume = async () => {
    if (!resumeText.trim() || analyzing) return;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const res = await fetch("/api/ai/resume-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText,
          targetRole: targetJob?.title || "Frontend React Intern",
          jobDescription: targetJob
            ? `${targetJob.summary} Required: ${targetJob.requirements.join("; ")}`
            : "",
        }),
      });
      const data = (await res.json()) as ResumeAnalysisResult & { error?: string };
      if (!res.ok || data.error) {
        setAnalysisError(data.error || "Unable to analyze resume.");
      } else {
        setAnalysisResult(data);
      }
    } catch {
      setAnalysisError("Network error while analyzing resume.");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <main className="flex-1 p-4 sm:p-6 flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline-lg text-primary-text">Career Hub</h1>
          <p className="font-body-sm text-secondary-text">
            Discover Bridgeon partner internships, full-time roles, and prepare your resume.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCareerTab("applications")}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full border border-border bg-light-surface text-primary-text px-4 font-body-sm hover:bg-light-surface-subtle shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              fact_check
            </span>
            <span>My Applications ({state.applications.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setCareerTab("resume-analyzer")}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-dark-card text-white px-4 font-body-sm hover:bg-[#202124] shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              document_scanner
            </span>
            <span>AI Resume Analyzer</span>
          </button>
        </div>
      </div>

      {/* Sub-Tabs + Quick Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <nav aria-label="Career Hub sections" className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "jobs", label: "Job Board" },
              { id: "resume-analyzer", label: "AI Resume Analyzer" },
              { id: "applications", label: "Application Tracker" },
            ] as const
          ).map((tab) => {
            const active = careerTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setCareerTab(tab.id)}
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

        {careerTab === "jobs" && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All Roles (${state.jobs.length})`, cls: "bg-light-surface-subtle text-primary-text border border-border" },
                { id: "internships", label: "Internships", cls: "bg-lavender text-on-lavender" },
                { id: "full-time", label: "Full-Time", cls: "bg-mint text-on-mint" },
                { id: "remote", label: "Remote", cls: "bg-soft-blue text-on-soft-blue" },
                { id: "react-dotnet", label: "React & .NET", cls: "bg-pink text-on-pink" },
              ] as const
            ).map((f) => {
              const active = roleFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRoleFilter(f.id)}
                  className={`font-label-sm rounded-full px-3 py-1 transition-colors ${
                    active ? "bg-dark-card text-white" : f.cls
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Subview 1: Job Board */}
      {careerTab === "jobs" && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <article className="lg:col-span-8 rounded-2xl bg-dark-card text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="font-label-sm bg-yellow text-on-yellow rounded-full px-2.5 py-0.5 self-start">
                  Bridgeon Placement Drive
                </span>
                <h2 className="font-headline-md text-white">
                  Check your resume alignment before applying
                </h2>
                <p className="font-body-sm text-white/80 max-w-xl">
                  Upload or paste your latest CV and compare it against any Bridgeon partner job
                  description for tailored skill gap feedback.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCareerTab("resume-analyzer")}
                className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-mint text-on-mint px-4 font-body-sm hover:opacity-90 shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  auto_awesome
                </span>
                <span>Analyze Resume</span>
              </button>
            </article>

            <div className="lg:col-span-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-border bg-lavender/40 p-4 flex flex-col justify-between">
                <span className="font-label-sm text-secondary-text">Active Applications</span>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="font-stat-lg text-primary-text tabular-nums">
                    {state.applications.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCareerTab("applications")}
                    className="font-label-sm text-primary-text underline"
                  >
                    Track
                  </button>
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-soft-blue/50 p-4 flex flex-col justify-between">
                <span className="font-label-sm text-secondary-text">Saved Roles</span>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="font-stat-lg text-primary-text tabular-nums">{savedCount}</span>
                  <span className="font-label-sm text-secondary-text">2 closing soon</span>
                </div>
              </div>
            </div>
          </div>

          <section aria-label="Open opportunities" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
            {filteredJobs.map((job) => {
              const applied = state.applications.some((a) => a.jobId === job.id);
              return (
                <article
                  key={job.id}
                  className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col justify-between gap-4 h-full"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-10 h-10 rounded-xl font-headline-md inline-flex items-center justify-center shrink-0 ${AVATAR_TONE[job.avatarTone]}`}
                        >
                          {job.initials}
                        </span>
                        <div>
                          <h2 className="font-title-md text-primary-text">{job.title}</h2>
                          <p className="font-body-sm text-secondary-text">{job.companyLine}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSaveJob(job.id)}
                        aria-label={`Save ${job.title}`}
                        className="p-1.5 rounded-full border border-border text-primary-text hover:bg-light-surface-subtle"
                      >
                        <span
                          className="material-symbols-outlined text-[17px]"
                          style={job.saved ? { fontVariationSettings: "'FILL' 1" } : undefined}
                          aria-hidden="true"
                        >
                          bookmark
                        </span>
                      </button>
                    </div>

                    <p className="font-body-sm text-secondary-text">{job.summary}</p>

                    <div className="flex flex-wrap gap-1.5">
                      <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${TYPE_TONE[job.typeTone]}`}>
                        {job.type}
                      </span>
                      {job.skills.map((skill) => (
                        <span
                          key={skill}
                          className="font-label-sm bg-light-surface-subtle text-primary-text border border-border rounded-full px-2.5 py-0.5"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                    <div>
                      <p className="font-title-md text-primary-text tabular-nums">{job.compensation}</p>
                      <p className="font-label-sm text-secondary-text">{job.postedAgo}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedJobId(job.id)}
                      className="h-9 inline-flex items-center justify-center rounded-full bg-dark-card text-white px-4 font-body-sm hover:bg-[#202124]"
                    >
                      {applied ? "Applied ✓" : "View Role"}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}

      {/* Subview 2: AI Resume Analyzer */}
      {careerTab === "resume-analyzer" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <section className="xl:col-span-7 rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline-md text-primary-text">Resume &amp; Target Role</h2>
                <p className="font-body-sm text-secondary-text">
                  Loaded from {state.profile.resumeFileName} • edit or paste updated text anytime
                </p>
              </div>
              <select
                value={targetRoleId}
                onChange={(e) => setTargetRoleId(e.target.value)}
                aria-label="Target partner role"
                className="rounded-full bg-light-surface-subtle border border-border px-3.5 py-1.5 font-body-sm text-primary-text"
              >
                {state.jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} — {j.companyLine.split("•")[0].trim()}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={12}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              className="w-full rounded-xl bg-light-surface-subtle border border-border p-4 font-code text-xs text-primary-text leading-relaxed focus:outline-none focus:ring-2 focus:ring-lavender"
            />

            <div className="flex items-center justify-between gap-3">
              <span className="font-label-sm text-secondary-text">
                Comparing against {targetJob?.title} requirements
              </span>
              <button
                type="button"
                disabled={analyzing}
                onClick={handleAnalyzeResume}
                className="h-9 inline-flex items-center gap-1.5 rounded-full bg-dark-card text-white px-5 font-body-sm hover:opacity-90 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  auto_awesome
                </span>
                {analyzing ? "Analyzing with AI..." : "Run AI Alignment Check"}
              </button>
            </div>

            {analysisError && (
              <div className="rounded-xl border border-error/30 bg-error/10 text-error p-3.5 font-body-sm">
                {analysisError}
              </div>
            )}
          </section>

          <aside className="xl:col-span-5 rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4">
            <h2 className="font-headline-md text-primary-text">Alignment Feedback</h2>

            {!analysisResult ? (
              <div className="rounded-xl bg-light-surface-subtle border border-dashed border-border p-6 text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[28px] text-secondary-text" aria-hidden="true">
                  document_scanner
                </span>
                <p className="font-title-md text-primary-text">Ready to scan your CV</p>
                <p className="font-body-sm text-secondary-text">
                  Select a target Bridgeon partner role and click &ldquo;Run AI Alignment Check&rdquo;
                  to get matched skills, gaps, and bullet improvements.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="rounded-2xl bg-lavender/50 p-4 flex items-center justify-between">
                  <div>
                    <span className="font-label-sm text-on-lavender">Role Alignment Score</span>
                    <p className="font-stat-lg text-on-lavender tabular-nums">
                      {analysisResult.matchScore}%
                    </p>
                  </div>
                  <span className="font-label-sm bg-white text-[#202124] rounded-full px-3 py-1">
                    {targetJob?.title}
                  </span>
                </div>

                <p className="font-body-sm text-primary-text">{analysisResult.summary}</p>

                <div>
                  <h3 className="font-title-md text-primary-text mb-1.5">Matched Skills</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {analysisResult.matchedSkills.map((s) => (
                      <span
                        key={s}
                        className="font-label-sm bg-mint text-on-mint rounded-full px-2.5 py-0.5"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-title-md text-primary-text mb-1.5">Gaps to Strengthen</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {analysisResult.missingSkills.map((s) => (
                      <span
                        key={s}
                        className="font-label-sm bg-pink text-on-pink rounded-full px-2.5 py-0.5"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-title-md text-primary-text mb-1.5">Recommended Updates</h3>
                  <ul className="flex flex-col gap-1.5 font-body-sm text-secondary-text list-disc pl-4">
                    {analysisResult.actionItems.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Subview 3: Application Tracker */}
      {careerTab === "applications" && (
        <div className="rounded-2xl border border-border bg-light-surface overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-border bg-light-surface-subtle font-label-sm text-secondary-text">
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4">Applied</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4">Next Step</th>
                <th className="py-3 px-4 text-right">Update Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-body-sm">
              {state.applications.map((app) => (
                <tr key={app.id} className="hover:bg-light-surface-subtle/50">
                  <td className="py-3.5 px-4 font-medium text-primary-text">{app.role}</td>
                  <td className="py-3.5 px-4 text-secondary-text">{app.company}</td>
                  <td className="py-3.5 px-4 text-secondary-text tabular-nums">{app.appliedDate}</td>
                  <td className="py-3.5 px-4">
                    <span className={`font-label-sm rounded-full px-2.5 py-0.5 ${STAGE_CLASS[app.stage]}`}>
                      {app.stage}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-secondary-text">{app.nextStep}</td>
                  <td className="py-3.5 px-4 text-right">
                    <select
                      aria-label={`Stage for ${app.role}`}
                      value={app.stage}
                      onChange={(e) =>
                        updateApplicationStage(app.id, e.target.value as JobApplication["stage"])
                      }
                      className="rounded-full bg-light-surface-subtle border border-border px-3 py-1 font-label-sm text-primary-text"
                    >
                      <option value="Applied">Applied</option>
                      <option value="Shortlisted">Shortlisted</option>
                      <option value="Interview">Interview</option>
                      <option value="Offer">Offer</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Job Detail Modal */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-card/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-light-surface border border-border p-6 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className={`w-11 h-11 rounded-xl font-headline-md inline-flex items-center justify-center shrink-0 ${AVATAR_TONE[selectedJob.avatarTone]}`}
                >
                  {selectedJob.initials}
                </span>
                <div>
                  <h2 className="font-headline-md text-primary-text">{selectedJob.title}</h2>
                  <p className="font-body-sm text-secondary-text">
                    {selectedJob.companyLine} • {selectedJob.compensation}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJobId(null)}
                className="w-8 h-8 rounded-full border border-border inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <p className="font-body-md text-primary-text">{selectedJob.summary}</p>

            <div className="rounded-xl bg-light-surface-subtle border border-border p-4 flex flex-col gap-2">
              <h3 className="font-title-md text-primary-text">Role Requirements</h3>
              <ul className="list-disc pl-4 font-body-sm text-secondary-text flex flex-col gap-1">
                {selectedJob.requirements.map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setTargetRoleId(selectedJob.id);
                  setSelectedJobId(null);
                  setCareerTab("resume-analyzer");
                }}
                className="h-9 flex-1 rounded-full border border-border bg-light-surface text-primary-text font-body-sm hover:bg-light-surface-subtle"
              >
                Check Resume Match
              </button>
              <button
                type="button"
                onClick={() => {
                  applyToJob(selectedJob.id);
                  setSelectedJobId(null);
                }}
                className="h-9 flex-1 rounded-full bg-dark-card text-white font-body-sm hover:opacity-90"
              >
                Apply Now
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
