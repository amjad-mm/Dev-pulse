import { describe, expect, it } from 'vitest';
import {
  hasDuplicateTag,
  normalizeTagInput,
} from '../components/TagInput';
import { validateRepoUrl } from '../components/ProjectFormModal';
import {
  PROJECT_STATUSES,
  statusClass,
  statusLabel,
} from '@/features/projects/utils/format';

describe('tag input helpers', () => {
  it('normalizes typed tags by trimming and collapsing whitespace', () => {
    expect(normalizeTagInput('  Backend   Developer , ')).toBe(
      'Backend Developer',
    );
    expect(normalizeTagInput('React,')).toBe('React');
    expect(normalizeTagInput('   ')).toBe('');
  });

  it('detects duplicates case-insensitively', () => {
    const roles = ['Frontend Developer', 'UI/UX Designer'];
    expect(hasDuplicateTag(roles, 'frontend developer')).toBe(true);
    expect(hasDuplicateTag(roles, '  UI/UX Designer  ')).toBe(true);
    expect(hasDuplicateTag(roles, 'Backend Developer')).toBe(false);
  });
});

describe('repository URL validation', () => {
  it('treats an empty value as optional', () => {
    expect(validateRepoUrl('')).toBeNull();
    expect(validateRepoUrl('   ')).toBeNull();
  });

  it('accepts http and https repository URLs', () => {
    expect(validateRepoUrl('https://github.com/org/repo')).toBeNull();
    expect(validateRepoUrl('http://gitlab.local/team/project')).toBeNull();
  });

  it('rejects unsupported schemes, whitespace, and oversized values', () => {
    expect(validateRepoUrl('ftp://example.com/repo')).not.toBeNull();
    expect(validateRepoUrl('javascript:alert(1)')).not.toBeNull();
    expect(validateRepoUrl('https://example.com/has space')).not.toBeNull();
    expect(
      validateRepoUrl(`https://example.com/${'a'.repeat(500)}`),
    ).not.toBeNull();
  });
});

describe('project status formatting', () => {
  it('formats the existing project statuses with distinct labels and classes', () => {
    expect(PROJECT_STATUSES.map((status) => status.value)).toEqual([
      'open',
      'paused',
      'closed',
    ]);
    expect(statusLabel('open')).toBe('Open for applications');
    expect(statusLabel('paused')).toBe('Recruitment paused');
    expect(statusLabel('closed')).toBe('Recruitment closed');
    expect(statusClass('open')).toBe('bg-mint text-on-mint');
    expect(statusClass('closed')).not.toBe(statusClass('open'));
  });
});
