import type { SupabaseClient } from '@supabase/supabase-js';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import { requireSupabaseClient } from '@/shared/lib/supabase';
import type { ArenaChallengeDefinition } from '../types/arena';
import type {
  LiveBattleChallengeView,
  LiveBattleCreateInput,
  LiveBattleEntry,
  LiveBattleParticipant,
  LiveBattleRepository,
  LiveBattleSnapshot,
  LiveBattleStatus,
  LiveBattleSubmitResult,
} from '../types/live-battle';
import { evaluateCodingChallenge } from '../lib/challenge-checks';
import {
  CHALLENGE_COLUMNS,
  mapChallengeRow,
  type ChallengeRow,
} from './supabase-arena-repository';

const LOAD_FALLBACK = 'Live Battle data could not be loaded. Please try again.';
const SAVE_FALLBACK = 'The battle could not be updated. Please try again.';
const SIGN_IN_REQUIRED = 'Please sign in to use Live Battle.';

const BATTLE_COLUMNS =
  'id,challenger_id,opponent_id,challenge_id,status,duration_mins,started_at,ends_at,challenger_code,opponent_code,challenger_submitted_at,opponent_submitted_at,winner_id,created_at,updated_at';
const PROFILE_COLUMNS = 'id,full_name,avatar_url,batch_code';

type Dict = Record<string, unknown>;

interface BattleRow {
  id: string;
  challenger_id: string;
  opponent_id: string | null;
  challenge_id: string;
  status: string;
  duration_mins: number;
  started_at: string | null;
  ends_at: string | null;
  challenger_code: string | null;
  opponent_code: string | null;
  challenger_submitted_at: string | null;
  opponent_submitted_at: string | null;
  winner_id: string | null;
  created_at: string;
  updated_at: string | null;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  batch_code: string | null;
}

const VALID_STATUSES: LiveBattleStatus[] = [
  'pending',
  'accepted',
  'active',
  'completed',
  'declined',
  'cancelled',
];

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function mapStatus(value: unknown): LiveBattleStatus {
  return typeof value === 'string' && (VALID_STATUSES as string[]).includes(value)
    ? (value as LiveBattleStatus)
    : 'cancelled';
}

function mapParticipant(row: ProfileRow): LiveBattleParticipant {
  return {
    id: row.id,
    name: asString(row.full_name).trim() || 'DevPulse Member',
    avatar: asString(row.avatar_url),
    batch: asString(row.batch_code),
  };
}

function toChallengeView(challenge: ArenaChallengeDefinition): LiveBattleChallengeView {
  const parsedDuration = parseInt(challenge.duration, 10);
  return {
    id: challenge.id,
    title: challenge.title,
    category: challenge.category,
    difficulty: challenge.difficulty,
    prompt: challenge.promptDetails,
    starterCode: challenge.starterCode,
    durationMins: Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : 15,
    xpReward: challenge.xp,
  };
}

function toError(error: unknown, fallback: string): Error {
  if (error instanceof Error && error.message && !error.message.includes('fetch')) {
    const ownMessages = [
      SIGN_IN_REQUIRED,
      'This battle is no longer available.',
      'Only the challenged player can respond to this battle.',
      'This challenge has already been answered or cancelled.',
      'Only the challenger can cancel this challenge.',
      'Only pending challenges can be cancelled.',
      'Only accepted battles can be started.',
      'This battle is not active.',
      'This battle has already finished.',
      'This challenge is no longer available.',
      'Live Battle challenges must be coding challenges.',
      'Choose an opponent from the list.',
    ];
    if (ownMessages.includes(error.message)) return error;
  }
  return new Error(friendlySupabaseError(error, fallback));
}

function evaluatePassed(
  challenge: ArenaChallengeDefinition,
  code: string,
): boolean {
  if (!code || code.trim().length === 0) return false;
  return evaluateCodingChallenge(challenge, code).passed;
}

function determineWinnerFromCodes(
  row: BattleRow,
  challenge: ArenaChallengeDefinition,
): string | null {
  const challengerPassed = evaluatePassed(challenge, asString(row.challenger_code));
  const opponentPassed = evaluatePassed(challenge, asString(row.opponent_code));
  if (challengerPassed && !opponentPassed) return row.challenger_id;
  if (opponentPassed && !challengerPassed) return row.opponent_id;
  if (challengerPassed && opponentPassed) {
    const challengerAt = Date.parse(asString(row.challenger_submitted_at));
    const opponentAt = Date.parse(asString(row.opponent_submitted_at));
    if (Number.isFinite(challengerAt) && Number.isFinite(opponentAt)) {
      if (challengerAt <= opponentAt) return row.challenger_id;
      return row.opponent_id;
    }
    if (Number.isFinite(challengerAt)) return row.challenger_id;
    if (Number.isFinite(opponentAt)) return row.opponent_id;
  }
  return null;
}

export class SupabaseLiveBattleRepository implements LiveBattleRepository {
  private tail: Promise<unknown> = Promise.resolve();

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(() => task());
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async resolveUser(
    supabase: SupabaseClient,
  ): Promise<{ id: string; fallbackName: string }> {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw new Error(friendlySupabaseError(error, SIGN_IN_REQUIRED));
    if (!data.user) throw new Error(SIGN_IN_REQUIRED);
    const email = typeof data.user.email === 'string' ? data.user.email : '';
    const fallbackName = email.split('@')[0]?.trim() || 'DevPulse Member';
    return { id: data.user.id, fallbackName };
  }

  private async loadSnapshotFor(
    supabase: SupabaseClient,
    uid: string,
    fallbackName: string,
  ): Promise<LiveBattleSnapshot> {
    const [profilesResult, challengesResult, battlesResult] = await Promise.all([
      supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .order('full_name', { ascending: true })
        .limit(300),
      supabase
        .from('challenges')
        .select(CHALLENGE_COLUMNS)
        .eq('is_active', true)
        .order('created_at', { ascending: true }),
      supabase
        .from('arena_battles')
        .select(BATTLE_COLUMNS)
        .or(`challenger_id.eq.${uid},opponent_id.eq.${uid}`)
        .order('updated_at', { ascending: false })
        .limit(100),
    ]);

    const queryError =
      profilesResult.error ?? challengesResult.error ?? battlesResult.error;
    if (queryError) {
      throw new Error(friendlySupabaseError(queryError, LOAD_FALLBACK));
    }

    const profileRows = (profilesResult.data ?? []) as unknown as ProfileRow[];
    const participants = new Map<string, LiveBattleParticipant>();
    for (const row of profileRows) {
      participants.set(row.id, mapParticipant(row));
    }
    const viewer: LiveBattleParticipant =
      participants.get(uid) ?? {
        id: uid,
        name: fallbackName,
        avatar: '',
        batch: '',
      };
    const opponents = profileRows
      .filter((row) => row.id !== uid)
      .map(mapParticipant);

    const challengeRows = (challengesResult.data ?? []) as unknown as ChallengeRow[];
    const catalog = challengeRows
      .map(mapChallengeRow)
      .filter((challenge): challenge is ArenaChallengeDefinition => challenge !== null);
    const challengeById = new Map(catalog.map((challenge) => [challenge.id, challenge]));

    const battleRows = (
      (battlesResult.data ?? []) as unknown as BattleRow[]
    ).map((row) => ({ ...row }));
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Expire active battles whose time window has ended.
    for (const row of battleRows) {
      if (row.status !== 'active') continue;
      const endsMs = Date.parse(asString(row.ends_at));
      if (!Number.isFinite(endsMs) || endsMs > nowMs) continue;
      const challenge = challengeById.get(row.challenge_id);
      const winnerId = challenge ? determineWinnerFromCodes(row, challenge) : null;
      const { error: expireError } = await supabase
        .from('arena_battles')
        .update({ status: 'completed', winner_id: winnerId, updated_at: nowIso })
        .eq('id', row.id)
        .eq('status', 'active');
      if (expireError) {
        throw new Error(friendlySupabaseError(expireError, LOAD_FALLBACK));
      }
      row.status = 'completed';
      row.winner_id = winnerId;
      row.updated_at = nowIso;
    }

    const battles: LiveBattleEntry[] = [];
    for (const row of battleRows) {
      const challenge = challengeById.get(row.challenge_id);
      if (!challenge) continue;
      const status = mapStatus(row.status);
      const isChallenger = row.challenger_id === uid;
      const isOpponent = row.opponent_id === uid;
      if (!isChallenger && !isOpponent) continue;

      const challenger =
        participants.get(row.challenger_id) ?? {
          id: row.challenger_id,
          name: 'DevPulse Member',
          avatar: '',
          batch: '',
        };
      const opponent = row.opponent_id
        ? participants.get(row.opponent_id) ?? {
            id: row.opponent_id,
            name: 'DevPulse Member',
            avatar: '',
            batch: '',
          }
        : null;
      const winnerId = row.winner_id ?? null;

      battles.push({
        id: row.id,
        challengerId: row.challenger_id,
        opponentId: row.opponent_id,
        challengeId: row.challenge_id,
        status,
        durationMins: Math.max(5, Math.min(60, Math.round(asNumber(row.duration_mins, 15)))),
        startedAt: row.started_at ?? null,
        endsAt: row.ends_at ?? null,
        winnerId,
        createdAt: asString(row.created_at),
        updatedAt: asString(row.updated_at) || asString(row.created_at),
        challenger,
        opponent,
        challenge: toChallengeView(challenge),
        isChallenger,
        isOpponent,
        myCode: isChallenger
          ? asString(row.challenger_code)
          : asString(row.opponent_code),
        mySubmittedAt: isChallenger
          ? row.challenger_submitted_at ?? null
          : row.opponent_submitted_at ?? null,
        opponentSubmitted: isChallenger
          ? Boolean(row.opponent_submitted_at)
          : Boolean(row.challenger_submitted_at),
        viewerWon: winnerId === uid,
      });
    }

    // Ensure completed battles grant their idempotent XP rewards to the viewer.
    const completedBattles = battles.filter(
      (entry) =>
        entry.status === 'completed' &&
        (entry.mySubmittedAt !== null || entry.viewerWon),
    );
    if (completedBattles.length > 0) {
      const { data: logData, error: logError } = await supabase
        .from('activity_logs')
        .select('action_type,reference_id')
        .eq('user_id', uid)
        .in('action_type', ['battle_completed', 'battle_won'])
        .limit(500);
      if (logError) {
        throw new Error(friendlySupabaseError(logError, LOAD_FALLBACK));
      }
      const logged = new Set(
        ((logData ?? []) as unknown as Array<{ action_type?: string; reference_id?: string }>).map(
          (entry) => `${asString(entry.action_type)}:${asString(entry.reference_id)}`,
        ),
      );
      for (const entry of completedBattles) {
        const rewardActions: Array<'battle_completed' | 'battle_won'> = [
          'battle_completed',
        ];
        if (entry.viewerWon) rewardActions.push('battle_won');
        for (const action of rewardActions) {
          const key = `${action}:${entry.id}`;
          if (logged.has(key)) continue;
          try {
            const { error } = await supabase.rpc('award_activity_xp', {
              p_action_type: action,
              p_reference_id: entry.id,
            });
            if (!error) logged.add(key);
          } catch {
            // Reward reconciliation is best-effort; loading battle history must not fail.
          }
        }
      }
    }

    return {
      viewer,
      opponents,
      challenges: catalog
        .filter((challenge) => challenge.category === 'coding')
        .map(toChallengeView),
      battles,
    };
  }

  async load(): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const user = await this.resolveUser(supabase);
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, LOAD_FALLBACK);
      }
    });
  }

  async createBattle(input: LiveBattleCreateInput): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const user = await this.resolveUser(supabase);
        const opponentId = typeof input.opponentId === 'string' ? input.opponentId : '';
        if (!opponentId || opponentId === user.id) {
          throw new Error('Choose an opponent from the list.');
        }
        const durationMins = Math.max(
          5,
          Math.min(60, Math.round(asNumber(input.durationMins, 15))),
        );

        const { data: opponentData, error: opponentError } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', opponentId)
          .maybeSingle();
        if (opponentError) throw opponentError;
        if (!opponentData) throw new Error('Choose an opponent from the list.');

        const { data: challengeData, error: challengeError } = await supabase
          .from('challenges')
          .select(CHALLENGE_COLUMNS)
          .eq('id', input.challengeId)
          .eq('is_active', true)
          .maybeSingle();
        if (challengeError) throw challengeError;
        const challenge = challengeData
          ? mapChallengeRow(challengeData as unknown as ChallengeRow)
          : null;
        if (!challenge) throw new Error('This challenge is no longer available.');
        if (challenge.category !== 'coding') {
          throw new Error('Live Battle challenges must be coding challenges.');
        }

        const { error: insertError } = await supabase.from('arena_battles').insert({
          challenger_id: user.id,
          opponent_id: opponentId,
          challenge_id: challenge.id,
          status: 'pending',
          duration_mins: durationMins,
        });
        if (insertError) throw insertError;

        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async respondBattle(battleId: string, accept: boolean): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const user = await this.resolveUser(supabase);
        const { data: battleData, error: battleError } = await supabase
          .from('arena_battles')
          .select('id,challenger_id,opponent_id,status')
          .eq('id', battleId)
          .maybeSingle();
        if (battleError) throw battleError;
        const battle = battleData as Dict | null;
        if (!battle) throw new Error('This battle is no longer available.');
        if (asString(battle.opponent_id) !== user.id) {
          throw new Error('Only the challenged player can respond to this battle.');
        }
        if (asString(battle.status) !== 'pending') {
          throw new Error('This challenge has already been answered or cancelled.');
        }
        const { error: updateError } = await supabase
          .from('arena_battles')
          .update({
            status: accept ? 'accepted' : 'declined',
            updated_at: new Date().toISOString(),
          })
          .eq('id', battleId)
          .eq('status', 'pending');
        if (updateError) throw updateError;
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async cancelBattle(battleId: string): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const user = await this.resolveUser(supabase);
        const { data: battleData, error: battleError } = await supabase
          .from('arena_battles')
          .select('id,challenger_id,status')
          .eq('id', battleId)
          .maybeSingle();
        if (battleError) throw battleError;
        const battle = battleData as Dict | null;
        if (!battle) throw new Error('This battle is no longer available.');
        if (asString(battle.challenger_id) !== user.id) {
          throw new Error('Only the challenger can cancel this challenge.');
        }
        if (asString(battle.status) !== 'pending') {
          throw new Error('Only pending challenges can be cancelled.');
        }
        const { error: updateError } = await supabase
          .from('arena_battles')
          .update({ status: 'cancelled', updated_at: new Date().toISOString() })
          .eq('id', battleId)
          .eq('status', 'pending');
        if (updateError) throw updateError;
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async startBattle(battleId: string): Promise<LiveBattleSnapshot> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const user = await this.resolveUser(supabase);
        const { data: battleData, error: battleError } = await supabase
          .from('arena_battles')
          .select('id,challenger_id,opponent_id,status,duration_mins')
          .eq('id', battleId)
          .maybeSingle();
        if (battleError) throw battleError;
        const battle = battleData as Dict | null;
        if (!battle) throw new Error('This battle is no longer available.');
        const isParticipant =
          asString(battle.challenger_id) === user.id ||
          asString(battle.opponent_id) === user.id;
        if (!isParticipant) throw new Error('This battle is no longer available.');
        if (asString(battle.status) !== 'accepted') {
          throw new Error('Only accepted battles can be started.');
        }
        const now = new Date();
        const durationMins = Math.max(
          5,
          Math.min(60, Math.round(asNumber(battle.duration_mins, 15))),
        );
        const endsAt = new Date(now.getTime() + durationMins * 60_000);
        const { error: updateError } = await supabase
          .from('arena_battles')
          .update({
            status: 'active',
            started_at: now.toISOString(),
            ends_at: endsAt.toISOString(),
            updated_at: now.toISOString(),
          })
          .eq('id', battleId)
          .eq('status', 'accepted');
        if (updateError) throw updateError;
        return await this.loadSnapshotFor(supabase, user.id, user.fallbackName);
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }

  async submitCode(battleId: string, code: string): Promise<LiveBattleSubmitResult> {
    return this.enqueue(async () => {
      try {
        const supabase = requireSupabaseClient();
        const user = await this.resolveUser(supabase);
        const { data: battleData, error: battleError } = await supabase
          .from('arena_battles')
          .select(BATTLE_COLUMNS)
          .eq('id', battleId)
          .maybeSingle();
        if (battleError) throw battleError;
        const battle = battleData as unknown as BattleRow | null;
        if (!battle) throw new Error('This battle is no longer available.');
        const isChallenger = battle.challenger_id === user.id;
        const isOpponent = battle.opponent_id === user.id;
        if (!isChallenger && !isOpponent) {
          throw new Error('This battle is no longer available.');
        }
        if (battle.status === 'completed') {
          throw new Error('This battle has already finished.');
        }
        if (battle.status !== 'active') {
          throw new Error('This battle is not active.');
        }

        const { data: challengeData, error: challengeError } = await supabase
          .from('challenges')
          .select(CHALLENGE_COLUMNS)
          .eq('id', battle.challenge_id)
          .maybeSingle();
        if (challengeError) throw challengeError;
        const challenge = challengeData
          ? mapChallengeRow(challengeData as unknown as ChallengeRow)
          : null;
        if (!challenge) throw new Error('This challenge is no longer available.');

        const safeCode = typeof code === 'string' ? code : '';
        const now = new Date();
        const nowIso = now.toISOString();

        const endsMs = Date.parse(asString(battle.ends_at));
        if (Number.isFinite(endsMs) && now.getTime() >= endsMs) {
          const winnerId = determineWinnerFromCodes(battle, challenge);
          const { error: expireError } = await supabase
            .from('arena_battles')
            .update({ status: 'completed', winner_id: winnerId, updated_at: nowIso })
            .eq('id', battleId)
            .eq('status', 'active');
          if (expireError) throw expireError;
          const snapshot = await this.loadSnapshotFor(
            supabase,
            user.id,
            user.fallbackName,
          );
          const refreshed = snapshot.battles.find((entry) => entry.id === battleId);
          return {
            snapshot,
            outcome: {
              passed: false,
              completed: true,
              won: refreshed?.viewerWon ?? false,
              xpAwarded: 0,
              checks: [
                {
                  label: 'Battle time window ended',
                  passed: false,
                  detail: 'The deadline for this battle has passed.',
                },
              ],
            },
          };
        }

        const evaluation = evaluateCodingChallenge(challenge, safeCode);
        const codeField = isChallenger ? 'challenger_code' : 'opponent_code';
        const submittedField = isChallenger
          ? 'challenger_submitted_at'
          : 'opponent_submitted_at';

        if (evaluation.passed) {
          const { data: updatedRows, error: completeError } = await supabase
            .from('arena_battles')
            .update({
              [codeField]: safeCode,
              [submittedField]: nowIso,
              status: 'completed',
              winner_id: user.id,
              updated_at: nowIso,
            })
            .eq('id', battleId)
            .eq('status', 'active')
            .select('id');
          if (completeError) throw completeError;

          const completedNow = (updatedRows ?? []).length > 0;
          let xpAwarded = 0;
          if (completedNow) {
            const { data: completedXp, error: completedError } = await supabase.rpc(
              'award_activity_xp',
              { p_action_type: 'battle_completed', p_reference_id: battleId },
            );
            if (completedError) throw completedError;
            xpAwarded += Math.max(0, Math.round(asNumber(completedXp, 0)));
            const { data: wonXp, error: wonError } = await supabase.rpc(
              'award_activity_xp',
              { p_action_type: 'battle_won', p_reference_id: battleId },
            );
            if (wonError) throw wonError;
            xpAwarded += Math.max(0, Math.round(asNumber(wonXp, 0)));
          }

          const snapshot = await this.loadSnapshotFor(
            supabase,
            user.id,
            user.fallbackName,
          );
          const refreshed = snapshot.battles.find((entry) => entry.id === battleId);
          return {
            snapshot,
            outcome: {
              passed: true,
              completed: true,
              won: refreshed?.viewerWon ?? completedNow,
              xpAwarded,
              checks: evaluation.checks,
            },
          };
        }

        const { error: failSaveError } = await supabase
          .from('arena_battles')
          .update({
            [codeField]: safeCode,
            [submittedField]: nowIso,
            updated_at: nowIso,
          })
          .eq('id', battleId)
          .eq('status', 'active');
        if (failSaveError) throw failSaveError;

        const snapshot = await this.loadSnapshotFor(
          supabase,
          user.id,
          user.fallbackName,
        );
        const refreshed = snapshot.battles.find((entry) => entry.id === battleId);
        return {
          snapshot,
          outcome: {
            passed: false,
            completed: refreshed?.status === 'completed',
            won: refreshed?.viewerWon ?? false,
            xpAwarded: 0,
            checks: evaluation.checks,
          },
        };
      } catch (error) {
        throw toError(error, SAVE_FALLBACK);
      }
    });
  }
}
