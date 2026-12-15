import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_CATALOG,
  SQL_CHALLENGES,
  challengesByCategory,
  findChallenge,
  isSqlChallenge,
  resolveChallengeId,
} from '../data/fixtures/challenges';
import { REASONING_ANSWER_KEYS } from '../data/fixtures/reasoning-key.local';
import { TYPING_PASSAGES } from '../data/fixtures/typing-texts';
import { ACHIEVEMENT_DEFINITIONS } from '../data/fixtures/achievements';
import {
  CATEGORY_ACTION,
  TRUSTED_BASELINE_XP,
  XP_RULES,
  categoryXpPoints,
} from '../data/xp-rules';
import { achievementDefinitionsForTest } from '../data/local/state';
import { countWords } from '../lib/typing-modes';
import { SQL_LIMITS } from '../lib/sql/limits';

describe('challenge catalog invariants', () => {
  it('contains the expected number of playable challenges', () => {
    expect(CHALLENGE_CATALOG).toHaveLength(20);
    expect(challengesByCategory('coding')).toHaveLength(4);
    expect(challengesByCategory('debugging')).toHaveLength(4);
    expect(challengesByCategory('sql')).toHaveLength(4);
    expect(challengesByCategory('logic')).toHaveLength(8);
  });

  it('uses unique ids', () => {
    const ids = CHALLENGE_CATALOG.map((challenge) => challenge.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('uses unique aliases that do not collide with ids', () => {
    const ids = new Set(CHALLENGE_CATALOG.map((challenge) => challenge.id));
    const aliases = CHALLENGE_CATALOG.flatMap((challenge) => challenge.aliases ?? []);
    expect(new Set(aliases).size).toBe(aliases.length);
    for (const alias of aliases) {
      expect(ids.has(alias)).toBe(false);
    }
  });

  it('keeps XP and action metadata consistent with the trusted rules', () => {
    for (const challenge of CHALLENGE_CATALOG) {
      expect(challenge.actionType).toBe(CATEGORY_ACTION[challenge.category]);
      expect(challenge.xp).toBe(XP_RULES[challenge.actionType]);
      expect(challenge.xp).toBe(categoryXpPoints(challenge.category));
    }
  });

  it('fills every required presentation field', () => {
    for (const challenge of CHALLENGE_CATALOG) {
      expect(['Easy', 'Medium', 'Hard']).toContain(challenge.difficulty);
      for (const field of [
        'title',
        'description',
        'promptDetails',
        'starterCode',
        'hint',
        'duration',
        'language',
      ] as const) {
        expect(typeof challenge[field]).toBe('string');
        expect(challenge[field].length).toBeGreaterThan(0);
      }
    }
  });

  it('gives every multiple-choice challenge four unique options', () => {
    for (const challenge of CHALLENGE_CATALOG) {
      if (challenge.category !== 'debugging' && challenge.category !== 'logic') continue;
      expect(challenge.options).toBeDefined();
      const options = challenge.options ?? [];
      expect(options).toHaveLength(4);
      expect(new Set(options.map((option) => option.id)).size).toBe(4);
      for (const option of options) {
        expect(option.id.length).toBeGreaterThan(0);
        expect(option.label.length).toBeGreaterThan(0);
      }
    }
  });

  it('does not attach multiple-choice options to coding challenges', () => {
    for (const challenge of challengesByCategory('coding')) {
      expect(challenge.options).toBeUndefined();
    }
  });
});

describe('challenge lookup', () => {
  it('resolves canonical ids and aliases', () => {
    expect(findChallenge('lru-cache')?.id).toBe('lru-cache');
    expect(findChallenge('ch-lru')?.id).toBe('lru-cache');
    expect(findChallenge('ch-sql')?.id).toBe('sql-top-earners');
    expect(findChallenge('ch-logic')?.id).toBe('logic-scheduling');
    expect(findChallenge('missing-challenge')).toBeUndefined();
  });

  it('resolves aliases to canonical ids and leaves unknown ids alone', () => {
    expect(resolveChallengeId('ch-sql')).toBe('sql-top-earners');
    expect(resolveChallengeId('lru-cache')).toBe('lru-cache');
    expect(resolveChallengeId('unknown')).toBe('unknown');
  });

  it('recognizes SQL challenges', () => {
    expect(isSqlChallenge(SQL_CHALLENGES[0])).toBe(true);
    const coding = findChallenge('lru-cache');
    expect(coding).toBeDefined();
    if (coding) expect(isSqlChallenge(coding)).toBe(false);
  });
});

describe('reasoning answer keys', () => {
  it('provides exactly one key per reasoning challenge', () => {
    const logicIds = challengesByCategory('logic').map((challenge) => challenge.id).sort();
    expect(Object.keys(REASONING_ANSWER_KEYS).sort()).toEqual(logicIds);
  });

  it('maps every key to a real option', () => {
    for (const challenge of challengesByCategory('logic')) {
      const key = REASONING_ANSWER_KEYS[challenge.id];
      expect(key).toBeDefined();
      const optionIds = (challenge.options ?? []).map((option) => option.id);
      expect(optionIds).toContain(key);
    }
  });

  it('does not contain keys for non-reasoning challenges', () => {
    for (const challenge of CHALLENGE_CATALOG) {
      if (challenge.category === 'logic') continue;
      expect(REASONING_ANSWER_KEYS[challenge.id]).toBeUndefined();
    }
  });
});

describe('SQL fixture invariants', () => {
  it('defines schema, seed, and expected results for every SQL challenge', () => {
    expect(SQL_CHALLENGES).toHaveLength(4);
    for (const challenge of SQL_CHALLENGES) {
      expect(challenge.schemaSql.length).toBeGreaterThan(0);
      expect(challenge.seedSql.length).toBeGreaterThan(0);
      expect(challenge.expected.columns.length).toBeGreaterThan(0);
      expect(challenge.expected.rows.length).toBeGreaterThan(0);
    }
  });

  it('keeps expected rows rectangular and within the cell type union', () => {
    for (const challenge of SQL_CHALLENGES) {
      expect(new Set(challenge.expected.columns).size).toBe(challenge.expected.columns.length);
      for (const row of challenge.expected.rows) {
        expect(row).toHaveLength(challenge.expected.columns.length);
        for (const cell of row) {
          expect(cell === null || ['string', 'number', 'boolean'].includes(typeof cell)).toBe(true);
        }
      }
    }
  });

  it('keeps SQL fixture SQL inside the sandbox size limits', () => {
    for (const challenge of SQL_CHALLENGES) {
      expect(challenge.schemaSql.length).toBeLessThanOrEqual(SQL_LIMITS.schemaBytes);
      expect(challenge.seedSql.length).toBeLessThanOrEqual(SQL_LIMITS.seedBytes);
      expect(challenge.starterCode.length).toBeLessThanOrEqual(SQL_LIMITS.queryChars);
    }
  });
});

describe('typing fixture invariants', () => {
  it('provides enough normal-English passages for the typing arena', () => {
    expect(TYPING_PASSAGES).toHaveLength(8);
    for (const passage of TYPING_PASSAGES) {
      expect(passage.trim().length).toBeGreaterThan(0);
      expect(countWords(passage)).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('achievement invariants', () => {
  it('uses unique ids and complete presentation fields', () => {
    expect(ACHIEVEMENT_DEFINITIONS.length).toBeGreaterThan(0);
    const ids = ACHIEVEMENT_DEFINITIONS.map((definition) => definition.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const definition of ACHIEVEMENT_DEFINITIONS) {
      expect(definition.title.length).toBeGreaterThan(0);
      expect(definition.description.length).toBeGreaterThan(0);
    }
  });

  it('keeps the test helper in sync with the definitions', () => {
    expect(achievementDefinitionsForTest().sort()).toEqual(
      ACHIEVEMENT_DEFINITIONS.map((definition) => definition.id).sort(),
    );
  });
});

describe('trusted baseline', () => {
  it('uses the fixed demo baseline', () => {
    expect(TRUSTED_BASELINE_XP).toBe(2480);
  });
});
