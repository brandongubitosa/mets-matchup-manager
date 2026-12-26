// Candidate lists and helpers for the Season Builder screen.

import type { ProjectionPlayer } from '../types/projection';
import { leagueContextFor, marginalWins, type FixedWarPlayer, type RosterMoves } from '../projection';
import { cachedHitter, cachedPitcher } from '../projection/team';
import { LINEUP_SLOTS } from '../projection/constants';
import { ageInSeason, playerRoles } from '../projection/players';
import { getFreeAgents, seasonData, type FreeAgent } from './projectionData';
import { MIN_SALARY, addedCost, playerCost } from './payroll';

export { seasonData };

export type CandidateSource = 'freeAgent' | 'trade' | 'callUp';

export interface Candidate {
  key: string;
  source: CandidateSource;
  mlbId: number | null;
  name: string;
  position: string;
  age: number | null;
  /** Team abbreviation (trade), previous team (free agent) or minor league level (call-up). */
  from: string;
  /** Projected WAR in a full-time role from our model (or FanGraphs for unmatched free agents). */
  war: number | null;
  fangraphsWar?: number | null;
  /** Wins added to the team if acquired now. */
  winsAdded: number;
  /** 2027 cost against the luxury tax: contract CBT hit, free agent median AAV, or the minimum. */
  cost: number;
  /** Signings with no MLB record are added by FanGraphs projected WAR. */
  fixedWar?: { id: string; name: string; war: number; isPitcher: boolean };
}

export const teamAbbr = (teamId: number) => seasonData.teams.find((t) => t.id === teamId)?.abbr ?? '';

/** Catchers rest more: their share of a 600 PA season. */
const CATCHER_SHARE = LINEUP_SLOTS.find((s) => s.pos === 'C')!.pa / 600;

/**
 * Expected WAR as a regular from our model: hitters over 600 PA (catchers 480), pitchers over a
 * standard role workload, both scaled by projected availability.
 */
export const playerWar = (p: ProjectionPlayer): { war: number; position: string } => {
  const lg = leagueContextFor(seasonData);
  const roles = playerRoles(p);
  const h = roles.hitter ? cachedHitter(p, lg) : null;
  const pit = roles.pitcher ? cachedPitcher(p, lg) : null;
  const hitWar = h ? h.warPer600 * h.availability * (h.position === 'C' ? CATCHER_SHARE : 1) : 0;
  const pitWar = pit ? pit.warPerRole * pit.availability : 0;
  if (h && pit) return { war: hitWar + pitWar, position: 'TWP' };
  if (pit) return { war: pitWar, position: pit.role };
  return { war: hitWar, position: h!.position };
};

const isOnTeam = (teamId: number, moves: RosterMoves, playerId: number) =>
  (moves.add ?? []).includes(playerId) ||
  ((seasonData.rosters[teamId] ?? []).includes(playerId) && !(moves.remove ?? []).includes(playerId));

const nameFilter = (query = '') => {
  const q = query.trim().toLowerCase();
  return (name: string) => name.toLowerCase().includes(q);
};

const playerCandidate = (p: ProjectionPlayer, source: 'trade' | 'callUp', from: string, cost: number): Candidate => ({
  key: `${source}-${p.id}`,
  source,
  mlbId: p.id,
  name: p.name,
  ...playerWar(p),
  age: ageInSeason(p.birthDate, seasonData.season),
  from,
  winsAdded: 0,
  cost,
});

/** Candidates shown per list. Wins added is computed only for these. */
const LIST_LENGTH = 40;

const best = (teamId: number, moves: RosterMoves, list: Candidate[]): Candidate[] =>
  list
    .sort((a, b) => (b.war ?? -9) - (a.war ?? -9))
    .slice(0, LIST_LENGTH)
    .map((c) => ({
      ...c,
      // Fixed-WAR signings add roughly one win per WAR.
      winsAdded: c.mlbId != null ? marginalWins(seasonData, teamId, moves, c.mlbId) : (c.fixedWar?.war ?? 0),
    }));

/** Unsigned free agents, best first. */
export const freeAgentCandidates = (
  teamId: number,
  moves: RosterMoves,
  opts: { query?: string; pitchers?: boolean; limit?: number } = {},
): Candidate[] => {
  const matches = nameFilter(opts.query);
  const signedHere = new Set((moves.addFixedWar ?? []).map((f) => f.id));
  const list = getFreeAgents({ unsignedOnly: true })
    .filter((fa) => matches(fa.name))
    .filter((fa) => opts.pitchers == null || fa.isPitcher === opts.pitchers)
    .filter((fa) => !(fa.mlbId != null && isOnTeam(teamId, moves, fa.mlbId)) && !signedHere.has(fa.fangraphsId))
    .map((fa) => toFreeAgentCandidate(fa));
  return best(teamId, moves, list);
};

const toFreeAgentCandidate = (fa: FreeAgent): Candidate => {
  const p = fa.mlbId != null ? seasonData.players[fa.mlbId] : undefined;
  const ours = p ? playerWar(p) : null;
  return {
    key: `fa-${fa.fangraphsId}`,
    source: 'freeAgent',
    mlbId: p ? p.id : null,
    name: fa.name,
    position: fa.position,
    age: fa.age,
    from: fa.prevTeam ?? '',
    war: ours ? ours.war : fa.warProj,
    fangraphsWar: fa.warProj,
    winsAdded: 0,
    cost: fa.medianAav ?? MIN_SALARY,
    fixedWar: p
      ? undefined
      : { id: fa.fangraphsId, name: fa.name, war: fa.warProj ?? 0, isPitcher: fa.isPitcher },
  };
};

/** Players on other teams' 40-man rosters, best first. */
export const tradeCandidates = (
  teamId: number,
  moves: RosterMoves,
  opts: { query?: string; limit?: number } = {},
): Candidate[] => {
  const matches = nameFilter(opts.query);
  const list: Candidate[] = [];
  for (const [otherId, ids] of Object.entries(seasonData.rosters)) {
    if (Number(otherId) === teamId) continue;
    for (const id of ids) {
      const p = seasonData.players[id];
      if (!p || isOnTeam(teamId, moves, id) || !matches(p.name)) continue;
      list.push(playerCandidate(p, 'trade', teamAbbr(Number(otherId)), playerCost(id).cbt));
    }
  }
  return best(teamId, moves, list);
};

/** Organization minor leaguers not on the 40-man. */
export const callUpCandidates = (
  teamId: number,
  moves: RosterMoves,
  opts: { query?: string; limit?: number } = {},
): Candidate[] => {
  const matches = nameFilter(opts.query);
  // Search the whole organization before the display limit so lower-ranked prospects stay reachable.
  const list = (seasonData.callUps[teamId] ?? [])
    .map((id) => seasonData.players[id])
    .filter((p): p is ProjectionPlayer => !!p && !isOnTeam(teamId, moves, p.id))
    .filter((p) => matches(p.name))
    .map((p) => {
      const lastLevel = [...p.milbHitting, ...p.milbPitching].sort((a, b) => b.season - a.season)[0]?.level ?? 'MiLB';
      return playerCandidate(p, 'callUp', lastLevel, addedCost(teamId, p.id).cbt);
    });
  return best(teamId, moves, list);
};

/** Applies a candidate to a set of moves. */
export const acquire = (moves: RosterMoves, c: Candidate): RosterMoves => {
  if (c.fixedWar) {
    const existing = moves.addFixedWar ?? [];
    if (existing.some((f) => f.id === c.fixedWar!.id)) return moves;
    return { ...moves, addFixedWar: [...existing, c.fixedWar] };
  }
  if (c.mlbId == null) return moves;
  return {
    ...moves,
    add: [...(moves.add ?? []).filter((id) => id !== c.mlbId), c.mlbId],
    remove: (moves.remove ?? []).filter((id) => id !== c.mlbId),
  };
};

/** Removes a player from the team: undoes an addition, or releases/trades away a rostered player. */
export const removePlayer = (moves: RosterMoves, playerId: number): RosterMoves => {
  if ((moves.add ?? []).includes(playerId)) {
    return { ...moves, add: moves.add!.filter((id) => id !== playerId) };
  }
  return { ...moves, remove: [...(moves.remove ?? []), playerId] };
};

/** Undoes a removal of an original roster player. */
export const restorePlayer = (moves: RosterMoves, playerId: number): RosterMoves => ({
  ...moves,
  remove: (moves.remove ?? []).filter((id) => id !== playerId),
});

export const removeFixedWar = (moves: RosterMoves, id: string): RosterMoves => ({
  ...moves,
  addFixedWar: (moves.addFixedWar ?? []).filter((f) => (f.id ?? f.name) !== id),
});

/** Validates moves read from storage; anything malformed is dropped rather than crashing the screen. */
export const sanitizeMoves = (raw: unknown): RosterMoves => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const r = raw as Record<string, unknown>;
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x)) : []);
  const fixed = Array.isArray(r.addFixedWar)
    ? r.addFixedWar.filter(
        (f): f is FixedWarPlayer =>
          !!f &&
          typeof f === 'object' &&
          typeof (f as FixedWarPlayer).name === 'string' &&
          typeof (f as FixedWarPlayer).war === 'number' &&
          Number.isFinite((f as FixedWarPlayer).war) &&
          typeof (f as FixedWarPlayer).isPitcher === 'boolean',
      )
    : [];
  const out: RosterMoves = {};
  if (ids(r.add).length) out.add = ids(r.add);
  if (ids(r.remove).length) out.remove = ids(r.remove);
  // Every signing needs a stable id so Undo can find it; older or hand-edited entries fall back to the name.
  if (fixed.length) out.addFixedWar = fixed.map((f) => ({ ...f, id: typeof f.id === 'string' && f.id ? f.id : f.name }));
  return out;
};

/** Human-readable list of moves for the summary chips. */
export const describeMoves = (moves: RosterMoves) => [
  ...(moves.add ?? []).map((id) => ({ kind: 'add' as const, id: String(id), name: seasonData.players[id]?.name ?? `#${id}` })),
  ...(moves.addFixedWar ?? []).map((f) => ({ kind: 'addFixed' as const, id: f.id ?? f.name, name: f.name })),
  ...(moves.remove ?? []).map((id) => ({ kind: 'remove' as const, id: String(id), name: seasonData.players[id]?.name ?? `#${id}` })),
];
