import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, FileText, Plus, Trash2, X } from 'lucide-react';
import { CORE_TECH_STACKS } from '@/shared/constants/tech-stacks';

export interface ResumeEducationItem {
  id: string;
  degree: string;
  school: string;
  year: string;
  score: string;
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  stack: string;
  link: string;
  bullets: string;
}

export interface ResumeExperienceItem {
  id: string;
  role: string;
  company: string;
  period: string;
  bullets: string;
}

export interface ResumeDraft {
  template: 'classic' | 'minimal';
  fullName: string;
  roleTitle: string;
  email: string;
  phone: string;
  location: string;
  github: string;
  linkedin: string;
  portfolio: string;
  summary: string;
  skillsText: string;
  education: ResumeEducationItem[];
  projects: ResumeProjectItem[];
  experience: ResumeExperienceItem[];
}

export interface ResumeBuilderProps {
  initialProfile?: {
    name?: string;
    email?: string;
    location?: string;
    github?: string;
    linkedin?: string;
    portfolio?: string;
    skills?: string[];
  };
  onApplyResume?: (plainText: string, fileName: string) => void;
  onClose?: () => void;
}

const DRAFT_KEY = 'dp_resume_builder_draft_v1';

const uid = () => Math.random().toString(36).slice(2, 9);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function splitBullets(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•\-*]+/, '').trim())
    .filter(Boolean);
}

function buildInitialDraft(
  profile?: ResumeBuilderProps['initialProfile'],
): ResumeDraft {
  const fallback: ResumeDraft = {
    template: 'classic',
    fullName: profile?.name?.trim() || '',
    roleTitle: 'Full-Stack Developer',
    email: profile?.email?.trim() || '',
    phone: '',
    location: profile?.location?.trim() || '',
    github: profile?.github?.trim() || '',
    linkedin: profile?.linkedin?.trim() || '',
    portfolio: profile?.portfolio?.trim() || '',
    summary: '',
    skillsText: profile?.skills?.length
      ? profile.skills.join(', ')
      : 'JavaScript, TypeScript, React, Node.js, SQL, Git',
    education: [{ id: uid(), degree: '', school: '', year: '', score: '' }],
    projects: [{ id: uid(), name: '', stack: '', link: '', bullets: '' }],
    experience: [{ id: uid(), role: '', company: '', period: '', bullets: '' }],
  };

  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ResumeDraft>;
    return {
      ...fallback,
      ...parsed,
      template: parsed.template === 'minimal' ? 'minimal' : 'classic',
      fullName: parsed.fullName || fallback.fullName,
      email: parsed.email || fallback.email,
      location: parsed.location || fallback.location,
      github: parsed.github || fallback.github,
      linkedin: parsed.linkedin || fallback.linkedin,
      portfolio: parsed.portfolio || fallback.portfolio,
      education:
        Array.isArray(parsed.education) && parsed.education.length > 0
          ? parsed.education
          : fallback.education,
      projects:
        Array.isArray(parsed.projects) && parsed.projects.length > 0
          ? parsed.projects
          : fallback.projects,
      experience:
        Array.isArray(parsed.experience) && parsed.experience.length > 0
          ? parsed.experience
          : fallback.experience,
    };
  } catch {
    return fallback;
  }
}

export function buildPlainTextResume(draft: ResumeDraft): string {
  const lines: string[] = [];
  const name = draft.fullName.trim() || 'Candidate';
  lines.push(name);
  if (draft.roleTitle.trim()) lines.push(draft.roleTitle.trim());
  const contact = [
    draft.email,
    draft.phone,
    draft.location,
    draft.github,
    draft.linkedin,
    draft.portfolio,
  ]
    .map((value) => value.trim())
    .filter(Boolean);
  if (contact.length > 0) lines.push(contact.join(' | '));
  if (draft.summary.trim()) {
    lines.push('', 'SUMMARY', draft.summary.trim());
  }
  const skills = draft.skillsText
    .split(',')
    .map((skill) => skill.trim())
    .filter(Boolean);
  if (skills.length > 0) {
    lines.push('', 'TECHNICAL SKILLS', skills.join(', '));
  }
  const expItems = draft.experience.filter(
    (item) => item.role.trim() || item.company.trim(),
  );
  if (expItems.length > 0) {
    lines.push('', 'EXPERIENCE');
    for (const item of expItems) {
      lines.push(
        `${item.role.trim()} — ${item.company.trim()}${
          item.period.trim() ? ` (${item.period.trim()})` : ''
        }`,
      );
      for (const bullet of splitBullets(item.bullets)) {
        lines.push(`- ${bullet}`);
      }
    }
  }
  const projItems = draft.projects.filter((item) => item.name.trim());
  if (projItems.length > 0) {
    lines.push('', 'PROJECTS');
    for (const item of projItems) {
      const meta = [item.stack.trim(), item.link.trim()]
        .filter(Boolean)
        .join(' | ');
      lines.push(`${item.name.trim()}${meta ? ` (${meta})` : ''}`);
      for (const bullet of splitBullets(item.bullets)) {
        lines.push(`- ${bullet}`);
      }
    }
  }
  const eduItems = draft.education.filter(
    (item) => item.degree.trim() || item.school.trim(),
  );
  if (eduItems.length > 0) {
    lines.push('', 'EDUCATION');
    for (const item of eduItems) {
      const tail = [item.year.trim(), item.score.trim()]
        .filter(Boolean)
        .join(' · ');
      lines.push(
        `${item.degree.trim()} — ${item.school.trim()}${
          tail ? ` (${tail})` : ''
        }`,
      );
    }
  }
  return lines.join('\n').trim();
}

function buildPrintableHtml(draft: ResumeDraft): string {
  const isClassic = draft.template === 'classic';
  const contact = [
    draft.email,
    draft.phone,
    draft.location,
    draft.github,
    draft.linkedin,
    draft.portfolio,
  ]
    .map((value) => value.trim())
    .filter(Boolean)
    .map(escapeHtml)
    .join(' &middot; ');

  const skills = draft.skillsText
    .split(',')
    .map((skill) => skill.trim())
    .filter(Boolean)
    .map(escapeHtml)
    .join(', ');

  const expHtml = draft.experience
    .filter((item) => item.role.trim() || item.company.trim())
    .map(
      (item) => `
      <div class="entry">
        <div class="row"><strong>${escapeHtml(item.role)}</strong><span>${escapeHtml(item.period)}</span></div>
        <div class="sub">${escapeHtml(item.company)}</div>
        ${
          splitBullets(item.bullets).length > 0
            ? `<ul>${splitBullets(item.bullets)
                .map((bullet) => `<li>${escapeHtml(bullet)}</li>`)
                .join('')}</ul>`
            : ''
        }
      </div>`,
    )
    .join('');

  const projHtml = draft.projects
    .filter((item) => item.name.trim())
    .map(
      (item) => `
      <div class="entry">
        <div class="row"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.stack)}</span></div>
        ${
          item.link.trim()
            ? `<div class="sub">${escapeHtml(item.link)}</div>`
            : ''
        }
        ${
          splitBullets(item.bullets).length > 0
            ? `<ul>${splitBullets(item.bullets)
                .map((bullet) => `<li>${escapeHtml(bullet)}</li>`)
                .join('')}</ul>`
            : ''
        }
      </div>`,
    )
    .join('');

  const eduHtml = draft.education
    .filter((item) => item.degree.trim() || item.school.trim())
    .map(
      (item) => `
      <div class="entry">
        <div class="row"><strong>${escapeHtml(item.degree)}</strong><span>${escapeHtml(item.year)}</span></div>
        <div class="sub">${escapeHtml(item.school)}${
          item.score.trim() ? ` &middot; ${escapeHtml(item.score)}` : ''
        }</div>
      </div>`,
    )
    .join('');

  const headingStyle = isClassic
    ? 'border-bottom: 1.5px solid #18181b; padding-bottom: 3px; letter-spacing: 0.08em; text-transform: uppercase;'
    : 'color: #b44318; letter-spacing: 0.06em; text-transform: uppercase;';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(draft.fullName.trim() || 'Resume')}</title>
<style>
  @page { size: A4; margin: 14mm 15mm; }
  body { font-family: ${isClassic ? "'Georgia', 'Times New Roman', serif" : "'Inter', 'Segoe UI', Arial, sans-serif"}; color: #111827; background: #ffffff; margin: 0; font-size: 10.5pt; line-height: 1.45; }
  header { text-align: ${isClassic ? 'center' : 'left'}; margin-bottom: 14px; ${isClassic ? '' : 'border-left: 3px solid #d9531e; padding-left: 12px;'} }
  h1 { margin: 0; font-size: 20pt; font-weight: 700; color: #09090b; }
  .role { font-size: 11pt; color: #3f3f46; margin-top: 2px; }
  .contact { font-size: 9pt; color: #52525b; margin-top: 6px; word-break: break-word; }
  section { margin-top: 13px; }
  h2 { font-size: 9.5pt; font-weight: 700; margin: 0 0 7px 0; ${headingStyle} }
  .entry { margin-bottom: 8px; page-break-inside: avoid; }
  .row { display: flex; justify-content: space-between; gap: 12px; font-size: 10.2pt; }
  .row span { color: #52525b; font-size: 9.3pt; white-space: nowrap; }
  .sub { font-size: 9.4pt; color: #52525b; margin-top: 1px; }
  ul { margin: 4px 0 0 18px; padding: 0; }
  li { margin-bottom: 2px; }
  p { margin: 0; }
</style>
</head>
<body>
  <header>
    <h1>${escapeHtml(draft.fullName.trim() || 'Your Name')}</h1>
    ${
      draft.roleTitle.trim()
        ? `<div class="role">${escapeHtml(draft.roleTitle)}</div>`
        : ''
    }
    ${contact ? `<div class="contact">${contact}</div>` : ''}
  </header>
  ${
    draft.summary.trim()
      ? `<section><h2>Summary</h2><p>${escapeHtml(draft.summary.trim())}</p></section>`
      : ''
  }
  ${
    skills
      ? `<section><h2>Technical Skills</h2><p>${skills}</p></section>`
      : ''
  }
  ${expHtml ? `<section><h2>Experience</h2>${expHtml}</section>` : ''}
  ${projHtml ? `<section><h2>Projects</h2>${projHtml}</section>` : ''}
  ${eduHtml ? `<section><h2>Education</h2>${eduHtml}</section>` : ''}
</body>
</html>`;
}

export const ResumeBuilder: React.FC<ResumeBuilderProps> = ({
  initialProfile,
  onApplyResume,
  onClose,
}) => {
  const [draft, setDraft] = useState<ResumeDraft>(() =>
    buildInitialDraft(initialProfile),
  );
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota errors
    }
  }, [draft]);

  const plainText = useMemo(() => buildPlainTextResume(draft), [draft]);
  const skillsList = useMemo(
    () =>
      draft.skillsText
        .split(',')
        .map((skill) => skill.trim())
        .filter(Boolean),
    [draft.skillsText],
  );

  const updateField = <K extends keyof ResumeDraft>(
    key: K,
    value: ResumeDraft[K],
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const selectedSkillKeys = useMemo(
    () => new Set(skillsList.map((skill) => skill.toLowerCase())),
    [skillsList],
  );

  const toggleSkill = (skill: string) => {
    const key = skill.toLowerCase();
    setDraft((prev) => {
      const current = prev.skillsText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      const exists = current.some((item) => item.toLowerCase() === key);
      const next = exists
        ? current.filter((item) => item.toLowerCase() !== key)
        : [...current, skill];
      return { ...prev, skillsText: next.join(', ') };
    });
  };

  const handleDownloadPdf = () => {
    const win = window.open('', '_blank', 'width=860,height=1040');
    if (!win) return;
    win.document.open();
    win.document.write(buildPrintableHtml(draft));
    win.document.close();
    win.focus();
    window.setTimeout(() => {
      win.print();
    }, 250);
  };

  const handleApply = () => {
    if (!onApplyResume) return;
    const safeSlug = (draft.fullName.trim() || 'devpulse-resume')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    onApplyResume(plainText, `${safeSlug || 'resume'}.txt`);
    setAppliedNotice('Saved to Prep Kit and ready for ATS check.');
    window.setTimeout(() => setAppliedNotice(null), 3200);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl"
            style={{
              background: 'var(--dp-accent-soft)',
              color: 'var(--dp-accent)',
            }}
          >
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h3
              className="text-base font-semibold"
              style={{ color: 'var(--dp-text)' }}
            >
              ATS Resume Builder
            </h3>
            <p
              className="text-xs"
              style={{ color: 'var(--dp-text-muted)' }}
            >
              Clean single-column layouts built for real technical recruiters.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="dp-inset inline-flex rounded-xl p-1">
            {(['classic', 'minimal'] as const).map((template) => {
              const active = draft.template === template;
              return (
                <button
                  key={template}
                  type="button"
                  onClick={() => updateField('template', template)}
                  aria-pressed={active}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                  style={
                    active
                      ? { background: 'var(--dp-accent)', color: '#fffdf9' }
                      : { color: 'var(--dp-text-secondary)' }
                  }
                >
                  {template === 'classic' ? 'Classic Tech' : 'Minimal Modern'}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="dp-btn-dark inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </button>

          {onApplyResume && (
            <button
              type="button"
              onClick={handleApply}
              className="dp-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
            >
              <Check className="h-3.5 w-3.5" />
              Save &amp; Use in Prep Kit
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close resume builder"
              className="dp-inset flex h-8 w-8 items-center justify-center rounded-xl"
              style={{ color: 'var(--dp-text-secondary)' }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {appliedNotice && (
        <div
          role="status"
          className="rounded-xl px-3.5 py-2 text-xs font-medium"
          style={{
            background: 'var(--dp-accent-soft)',
            border: '1px solid var(--dp-accent-border)',
            color: 'var(--dp-accent)',
          }}
        >
          {appliedNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Form Column */}
        <div className="space-y-4 xl:col-span-7">
          <div className="dp-card space-y-3 rounded-2xl p-4">
            <h4
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: 'var(--dp-text-muted)' }}
            >
              Basics &amp; Links
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                className="dp-input w-full rounded-xl px-3 py-2 text-sm"
                placeholder="Full Name"
                aria-label="Full Name"
                value={draft.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
              />
              <input
                className="dp-input w-full rounded-xl px-3 py-2 text-sm"
                placeholder="Target Role (e.g. Frontend Developer)"
                aria-label="Target Role"
                value={draft.roleTitle}
                onChange={(e) => updateField('roleTitle', e.target.value)}
              />
              <input
                className="dp-input w-full rounded-xl px-3 py-2 text-sm"
                placeholder="Email"
                aria-label="Email"
                value={draft.email}
                onChange={(e) => updateField('email', e.target.value)}
              />
              <input
                className="dp-input w-full rounded-xl px-3 py-2 text-sm"
                placeholder="Phone"
                aria-label="Phone"
                value={draft.phone}
                onChange={(e) => updateField('phone', e.target.value)}
              />
              <input
                className="dp-input w-full rounded-xl px-3 py-2 text-sm"
                placeholder="City, State (e.g. Kochi, Kerala)"
                aria-label="Location"
                value={draft.location}
                onChange={(e) => updateField('location', e.target.value)}
              />
              <input
                className="dp-input w-full rounded-xl px-3 py-2 text-sm"
                placeholder="GitHub URL"
                aria-label="GitHub URL"
                value={draft.github}
                onChange={(e) => updateField('github', e.target.value)}
              />
              <input
                className="dp-input w-full rounded-xl px-3 py-2 text-sm"
                placeholder="LinkedIn URL"
                aria-label="LinkedIn URL"
                value={draft.linkedin}
                onChange={(e) => updateField('linkedin', e.target.value)}
              />
              <input
                className="dp-input w-full rounded-xl px-3 py-2 text-sm"
                placeholder="Portfolio URL (optional)"
                aria-label="Portfolio URL"
                value={draft.portfolio}
                onChange={(e) => updateField('portfolio', e.target.value)}
              />
            </div>
            <textarea
              rows={2}
              className="dp-input w-full rounded-xl px-3 py-2 text-sm"
              placeholder="Short 2-line summary of what you build and your strongest stack..."
              aria-label="Professional summary"
              value={draft.summary}
              onChange={(e) => updateField('summary', e.target.value)}
            />
            <input
              className="dp-input w-full rounded-xl px-3 py-2 text-sm"
              placeholder="Skills (comma-separated: React, TypeScript, Node.js, PostgreSQL)"
              aria-label="Skills"
              value={draft.skillsText}
              onChange={(e) => updateField('skillsText', e.target.value)}
            />
            <div
              role="group"
              aria-label="Quick-toggle skills"
              className="flex flex-wrap gap-1.5 pt-0.5"
            >
              {CORE_TECH_STACKS.map((skill) => {
                const active = selectedSkillKeys.has(skill.toLowerCase());
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => toggleSkill(skill)}
                    aria-pressed={active}
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer hover:brightness-95"
                    style={
                      active
                        ? {
                            background: 'var(--dp-accent)',
                            borderColor: 'var(--dp-accent)',
                            color: '#fffdf9',
                          }
                        : {
                            background: 'var(--dp-card-bg-solid)',
                            borderColor: 'var(--dp-inset-border)',
                            color: 'var(--dp-text-secondary)',
                          }
                    }
                  >
                    {active && (
                      <Check className="h-3 w-3" aria-hidden="true" />
                    )}
                    {skill}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Projects */}
          <div className="dp-card space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h4
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--dp-text-muted)' }}
              >
                Projects
              </h4>
              <button
                type="button"
                onClick={() =>
                  updateField('projects', [
                    ...draft.projects,
                    { id: uid(), name: '', stack: '', link: '', bullets: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium"
                style={{ color: 'var(--dp-accent)' }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Project
              </button>
            </div>
            {draft.projects.map((proj, idx) => (
              <div key={proj.id} className="dp-inset space-y-2.5 rounded-xl p-3">
                <div className="flex items-center gap-2">
                  <input
                    className="dp-input flex-1 rounded-lg px-2.5 py-1.5 text-sm"
                    placeholder="Project Name"
                    aria-label="Project Name"
                    value={proj.name}
                    onChange={(e) => {
                      const next = [...draft.projects];
                      next[idx] = { ...proj, name: e.target.value };
                      updateField('projects', next);
                    }}
                  />
                  <input
                    className="dp-input flex-1 rounded-lg px-2.5 py-1.5 text-sm"
                    placeholder="Stack (React, Supabase)"
                    aria-label="Project Stack"
                    value={proj.stack}
                    onChange={(e) => {
                      const next = [...draft.projects];
                      next[idx] = { ...proj, stack: e.target.value };
                      updateField('projects', next);
                    }}
                  />
                  {draft.projects.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove project"
                      onClick={() =>
                        updateField(
                          'projects',
                          draft.projects.filter((p) => p.id !== proj.id),
                        )
                      }
                      className="p-1.5"
                      style={{ color: 'var(--dp-text-muted)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <input
                  className="dp-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                  placeholder="Project link (GitHub or live URL)"
                  aria-label="Project Link"
                  value={proj.link}
                  onChange={(e) => {
                    const next = [...draft.projects];
                    next[idx] = { ...proj, link: e.target.value };
                    updateField('projects', next);
                  }}
                />
                <textarea
                  rows={2}
                  className="dp-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                  placeholder="Highlights (one per line)"
                  aria-label="Project Highlights"
                  value={proj.bullets}
                  onChange={(e) => {
                    const next = [...draft.projects];
                    next[idx] = { ...proj, bullets: e.target.value };
                    updateField('projects', next);
                  }}
                />
              </div>
            ))}
          </div>

          {/* Experience */}
          <div className="dp-card space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h4
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--dp-text-muted)' }}
              >
                Experience
              </h4>
              <button
                type="button"
                onClick={() =>
                  updateField('experience', [
                    ...draft.experience,
                    { id: uid(), role: '', company: '', period: '', bullets: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium"
                style={{ color: 'var(--dp-accent)' }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Experience
              </button>
            </div>
            {draft.experience.map((exp, idx) => (
              <div key={exp.id} className="dp-inset space-y-2.5 rounded-xl p-3">
                <div className="flex items-center gap-2">
                  <input
                    className="dp-input flex-1 rounded-lg px-2.5 py-1.5 text-sm"
                    placeholder="Role (e.g. Frontend Intern)"
                    aria-label="Experience Role"
                    value={exp.role}
                    onChange={(e) => {
                      const next = [...draft.experience];
                      next[idx] = { ...exp, role: e.target.value };
                      updateField('experience', next);
                    }}
                  />
                  <input
                    className="dp-input flex-1 rounded-lg px-2.5 py-1.5 text-sm"
                    placeholder="Company"
                    aria-label="Company"
                    value={exp.company}
                    onChange={(e) => {
                      const next = [...draft.experience];
                      next[idx] = { ...exp, company: e.target.value };
                      updateField('experience', next);
                    }}
                  />
                  {draft.experience.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove experience"
                      onClick={() =>
                        updateField(
                          'experience',
                          draft.experience.filter((item) => item.id !== exp.id),
                        )
                      }
                      className="p-1.5"
                      style={{ color: 'var(--dp-text-muted)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <input
                  className="dp-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                  placeholder="Period (e.g. Jun 2025 – Present)"
                  aria-label="Experience Period"
                  value={exp.period}
                  onChange={(e) => {
                    const next = [...draft.experience];
                    next[idx] = { ...exp, period: e.target.value };
                    updateField('experience', next);
                  }}
                />
                <textarea
                  rows={2}
                  className="dp-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                  placeholder="Impact & responsibilities (one per line)"
                  aria-label="Experience Highlights"
                  value={exp.bullets}
                  onChange={(e) => {
                    const next = [...draft.experience];
                    next[idx] = { ...exp, bullets: e.target.value };
                    updateField('experience', next);
                  }}
                />
              </div>
            ))}
          </div>

          {/* Education */}
          <div className="dp-card space-y-3 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h4
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--dp-text-muted)' }}
              >
                Education
              </h4>
              <button
                type="button"
                onClick={() =>
                  updateField('education', [
                    ...draft.education,
                    { id: uid(), degree: '', school: '', year: '', score: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium"
                style={{ color: 'var(--dp-accent)' }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Education
              </button>
            </div>
            {draft.education.map((edu, idx) => (
              <div key={edu.id} className="dp-inset space-y-2.5 rounded-xl p-3">
                <div className="flex items-center gap-2">
                  <input
                    className="dp-input flex-1 rounded-lg px-2.5 py-1.5 text-sm"
                    placeholder="Degree (e.g. B.Tech CSE)"
                    aria-label="Degree"
                    value={edu.degree}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, degree: e.target.value };
                      updateField('education', next);
                    }}
                  />
                  <input
                    className="dp-input flex-1 rounded-lg px-2.5 py-1.5 text-sm"
                    placeholder="School / University"
                    aria-label="School"
                    value={edu.school}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, school: e.target.value };
                      updateField('education', next);
                    }}
                  />
                  {draft.education.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove education"
                      onClick={() =>
                        updateField(
                          'education',
                          draft.education.filter((item) => item.id !== edu.id),
                        )
                      }
                      className="p-1.5"
                      style={{ color: 'var(--dp-text-muted)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    className="dp-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                    placeholder="Year (e.g. 2026)"
                    aria-label="Graduation Year"
                    value={edu.year}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, year: e.target.value };
                      updateField('education', next);
                    }}
                  />
                  <input
                    className="dp-input w-full rounded-lg px-2.5 py-1.5 text-sm"
                    placeholder="CGPA / Percentage"
                    aria-label="Score"
                    value={edu.score}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, score: e.target.value };
                      updateField('education', next);
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Preview Column */}
        <div className="min-w-0 xl:col-span-5">
          <div className="dp-card space-y-3 rounded-2xl p-4 xl:sticky xl:top-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: 'var(--dp-text-muted)' }}
              >
                Live ATS Preview
              </h4>
              <span className="dp-pill-xp rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
                {skillsList.length} skill{skillsList.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="dp-inset max-h-[540px] overflow-y-auto rounded-xl p-3.5">
              <pre
                className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed"
                style={{ color: 'var(--dp-text-secondary)' }}
              >
                {plainText}
              </pre>
            </div>
            <p className="text-[11.5px]" style={{ color: 'var(--dp-text-muted)' }}>
              Switch between Classic Tech and Minimal Modern before downloading;
              your draft stays saved on this device.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
