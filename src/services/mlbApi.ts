import axios, { AxiosError } from 'axios';
import axiosRetry from 'axios-retry';
import {
  Player,
  MatchupStats,
  MatchupResult,
  RosterPlayer,
  MLBRosterResponse,
  MLBPlayerResponse,
  MLBStatsResponse,
  ApiResult,
  PitcherSeasonStats,
  BatterPredictionItem,
  TeamPredictionData,
  GamePredictionResult,
  HotZone,
  PitcherArsenalPitch,
  PitchTypeStats,
  PitchArsenalMatchup,
  RecentBatterStats,
  RecentPitcherStats,
  BatterSplitEntry,
  LiveGame,
  LineupPlayer,
  LiveGameState,
  MLBHittingStat,
  TeamStaffStats,
  BullpenPitcherStatus,
  TeamBullpenStatus,
  TodaysGame,
} from '../types';
import { BALLPARK_INFO } from '../constants';
import { formTag } from '../utils/form';
import { isCalledOff, isGameFinal, isGameInProgress, isStatusFinal } from '../utils/liveGame';
import { withCacheAndDedupe, invalidateCacheKey } from './apiCache';

const BASE_URL = 'https://statsapi.mlb.com/api/v1';
const API_TIMEOUT_MS = 10000;

/**
 * Origin of this app's own Vercel functions (/api/*). Empty on web, where they share the
 * page's origin; native builds must set EXPO_PUBLIC_API_BASE_URL to the deployed site.
 */
const SERVER_API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? '';

type MLBPerson = MLBPlayerResponse['people'][number];

const api = axios.create({
  baseURL: BASE_URL,
  timeout: API_TIMEOUT_MS,
});

axiosRetry(api, {
  retries: 3,
  retryDelay: axiosRetry.exponentialDelay,
  retryCondition: (error) => {
    const status = error.response?.status;
    if (status === 429) return true;
    if (status != null && status >= 500) return true;
    return axiosRetry.isNetworkOrIdempotentRequestError(error);
  },
});

/** Returned when the schedule has no game for the team on the requested calendar day. */
export const NO_GAME_SCHEDULED_TODAY = 'No game scheduled today';

export function invalidateLiveScoresCache(): void {
  invalidateCacheKey(`liveScores:${mlbToday()}`);
}

export function invalidateTodaysGameCache(teamId: number): void {
  invalidateCacheKey(`todaysGame:${teamId}:${mlbToday()}`);
}

export function invalidateGameLineupCache(gameId: number): void {
  invalidateCacheKey(`gameLineup:${gameId}`);
}

export function invalidateTeamRosterCache(teamId: number): void {
  invalidateCacheKey(`teamRoster:${teamId}`);
}

// Rosters give only the full name.
const splitName = (fullName: string, firstName?: string, lastName?: string) => {
  const [first, ...rest] = fullName.split(' ');
  return firstName && lastName ? { firstName, lastName } : { firstName: first, lastName: rest.join(' ') };
};

const toPlayer = (person: MLBPerson): Player => ({
  id: person.id,
  fullName: person.fullName,
  firstName: person.firstName,
  lastName: person.lastName,
  primaryNumber: person.primaryNumber,
  position: person.primaryPosition,
  batSide: person.batSide,
  pitchHand: person.pitchHand,
});

const formatError = (error: unknown): string => {
  if (error instanceof AxiosError) {
    if (error.code === 'ECONNABORTED') return 'Request timed out. Please try again.';
    if (error.response?.status === 404) return 'Data not found.';
    return error.message === 'Network Error' ? 'Check your connection.' : `Network error: ${error.message}`;
  }
  return 'An unexpected error occurred.';
};

export const getPlayerDetails = async (playerId: number): Promise<ApiResult<Player>> => {
  try {
    const response = await api.get<MLBPlayerResponse>(`/people/${playerId}`);
    const person = response.data?.people?.[0];
    return person ? { success: true, data: toPlayer(person) } : { success: false, error: 'Player not found' };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export const getTeamRoster = async (teamId: number): Promise<ApiResult<RosterPlayer[]>> => {
  return withCacheAndDedupe(
    `teamRoster:${teamId}`,
    90_000,
    async () => {
      try {
        const response = await api.get<MLBRosterResponse>(`/teams/${teamId}/roster?rosterType=active`);
        const roster = response.data?.roster ?? [];

        return {
          success: true,
          data: roster.map(({ person, jerseyNumber, position, status }) => ({
            id: person.id,
            fullName: person.fullName,
            ...splitName(person.fullName, person.firstName, person.lastName),
            jerseyNumber,
            position,
            status,
          })),
        };
      } catch (error) {
        return { success: false, error: formatError(error) };
      }
    },
    (r) => r.success
  );
};

const filterRoster = async (
  teamId: number,
  include: (player: RosterPlayer) => boolean
): Promise<ApiResult<RosterPlayer[]>> => {
  const result = await getTeamRoster(teamId);
  return result.success ? { success: true, data: result.data.filter(include) } : result;
};

// Two-way players (TWP) appear in both lists.
export const getTeamPitchers = (teamId: number) =>
  filterRoster(teamId, (p) => p.position.type === 'Pitcher' || p.position.abbreviation === 'TWP');

export const getTeamBatters = (teamId: number) =>
  filterRoster(teamId, (p) => p.position.type !== 'Pitcher' || p.position.abbreviation === 'TWP');

const HITTING_COUNTS = [
  'gamesPlayed',
  'plateAppearances',
  'atBats',
  'hits',
  'doubles',
  'triples',
  'homeRuns',
  'rbi',
  'baseOnBalls',
  'hitByPitch',
  'sacFlies',
  'strikeOuts',
] as const;

const sumHitting = (lines: Array<MLBHittingStat | undefined>): MLBHittingStat => {
  const total: MLBHittingStat = {};
  for (const key of HITTING_COUNTS) total[key] = lines.reduce((sum, line) => sum + (line?.[key] ?? 0), 0);
  return total;
};

/** Career line against one pitcher, summed over seasons. Null if they have never met. */
const careerVsPitcher = (splits: Array<{ stat?: MLBHittingStat }>): MLBHittingStat | null => {
  const total = sumHitting(splits.map((s) => s.stat));
  return total.plateAppearances || total.atBats ? total : null;
};

const calculateStats = (stats: MLBHittingStat): MatchupStats => {
  const atBats = stats.atBats ?? 0;
  const hits = stats.hits ?? 0;
  const walks = stats.baseOnBalls ?? 0;
  const hitByPitch = stats.hitByPitch ?? 0;
  const sacFlies = stats.sacFlies ?? 0;
  const doubles = stats.doubles ?? 0;
  const triples = stats.triples ?? 0;
  const homeRuns = stats.homeRuns ?? 0;

  const totalBases = hits + doubles + (triples * 2) + (homeRuns * 3);

  const avg = atBats > 0 ? (hits / atBats).toFixed(3) : '.000';
  const obpDenom = atBats + walks + hitByPitch + sacFlies;
  const obp = obpDenom > 0 ? ((hits + walks + hitByPitch) / obpDenom).toFixed(3) : '.000';
  const slg = atBats > 0 ? (totalBases / atBats).toFixed(3) : '.000';
  const opsValue = parseFloat(obp) + parseFloat(slg);

  const pa = stats.plateAppearances;
  return {
    gamesPlayed: stats.gamesPlayed ?? 0,
    ...(pa != null && pa > 0 ? { plateAppearances: pa } : {}),
    atBats,
    hits,
    doubles,
    triples,
    homeRuns,
    rbi: stats.rbi ?? 0,
    walks,
    strikeouts: stats.strikeOuts ?? 0,
    avg: avg.replace('0.', '.'),
    obp: obp.replace('0.', '.'),
    slg: slg.replace('0.', '.'),
    ops: opsValue.toFixed(3).replace('0.', '.'),
  };
};

export const getBatterVsPitcher = async (
  batterId: number,
  pitcherId: number
): Promise<ApiResult<MatchupResult>> => {
  try {
    const [matchupResponse, batterResponse, pitcherResponse, seasonResponse] = await Promise.all([
      api.get<MLBStatsResponse>(
        `/people/${batterId}/stats?stats=vsPlayerTotal&opposingPlayerId=${pitcherId}&group=hitting`
      ),
      api.get<MLBPlayerResponse>(`/people/${batterId}`),
      api.get<MLBPlayerResponse>(`/people/${pitcherId}`),
      api.get<MLBStatsResponse>(
        `/people/${batterId}/stats?stats=season&group=hitting`
      ),
    ]);

    const batterData = batterResponse.data?.people?.[0];
    const pitcherData = pitcherResponse.data?.people?.[0];

    if (!batterData || !pitcherData) {
      return { success: false, error: 'Could not find player information' };
    }

    const matchupSplits = matchupResponse.data?.stats?.[0]?.splits ?? [];
    const seasonStats = seasonResponse.data?.stats?.[0]?.splits?.[0]?.stat;

    return {
      success: true,
      data: {
        batter: toPlayer(batterData),
        pitcher: toPlayer(pitcherData),
        stats: calculateStats(careerVsPitcher(matchupSplits) ?? {}),
        seasonStats: seasonStats ? calculateStats(seasonStats) : undefined,
      },
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export const getTodaysGameForTeam = async (teamId: number): Promise<ApiResult<TodaysGame>> => {
  const today = mlbToday();
  return withCacheAndDedupe(
    `todaysGame:${teamId}:${today}`,
    45_000,
    async () => {
      try {
        const response = await api.get(
          `/schedule?sportId=1&teamId=${teamId}&date=${today}&hydrate=probablePitcher,linescore`
        );

        const games = response.data?.dates?.[0]?.games;
        if (!games || games.length === 0) {
          return { success: false, error: NO_GAME_SCHEDULED_TODAY };
        }

        // Doubleheaders: the game being played, else the next one, else the last one played.
        type ScheduledGame = { status?: { abstractGameState?: string; detailedState?: string; codedGameState?: string } };
        const inProgress = (g: ScheduledGame) => g.status?.abstractGameState === 'Live';
        const upcoming = (g: ScheduledGame) => !isStatusFinal(g.status) && !isCalledOff(g.status);
        const played = games.filter((g: ScheduledGame) => isStatusFinal(g.status));
        const game = games.find(inProgress) ?? games.find(upcoming) ?? played[played.length - 1] ?? games[0];
        const isHome = game.teams.home.team.id === teamId;
        const [mine, theirs] = isHome ? [game.teams.home, game.teams.away] : [game.teams.away, game.teams.home];

        const abstractState: string = game.status?.abstractGameState ?? 'Preview';
        const detailedState: string = game.status?.detailedState ?? '';
        let status: TodaysGame['status'] = 'Preview';
        if (isCalledOff(game.status)) {
          status = detailedState.startsWith('Cancel') ? 'Cancelled' : 'Postponed';
        } else if (detailedState.includes('Suspended')) {
          status = 'Delayed';
        } else if (abstractState === 'Final' || abstractState === 'Live') {
          status = abstractState;
        } else if (detailedState.includes('Delay')) {
          status = 'Delayed';
        }

        const team = (side: { team: { id: number; name: string } }) => ({ id: side.team.id, name: side.team.name });
        const pitcher = (side: { probablePitcher?: { id: number; fullName: string } }) =>
          side.probablePitcher && { id: side.probablePitcher.id, fullName: side.probablePitcher.fullName };

        return {
          success: true,
          data: {
            gameId: game.gamePk,
            homeTeam: team(game.teams.home),
            awayTeam: team(game.teams.away),
            gameTime: game.gameDate,
            isHome,
            opponent: team(theirs),
            probablePitcher: pitcher(theirs),
            myProbablePitcher: pitcher(mine),
            status,
            homeScore: game.teams.home.score ?? game.linescore?.teams?.home?.runs,
            awayScore: game.teams.away.score ?? game.linescore?.teams?.away?.runs,
          },
        };
      } catch (error) {
        return { success: false, error: formatError(error) };
      }
    },
    (r) => r.success || r.error === NO_GAME_SCHEDULED_TODAY
  );
};

/** The opposing starter from the boxscore, for games with no probable pitcher announced. */
export const getOpposingPitcherForTeam = async (gameId: number, teamId: number): Promise<ApiResult<Player>> => {
  return withCacheAndDedupe(
    `oppPitcher:${gameId}:${teamId}`,
    30_000,
    async () => {
      try {
        const response = await api.get(`/game/${gameId}/boxscore`);
        const teams = response.data?.teams;

        if (!teams) {
          return { success: false, error: 'Could not load game data' };
        }

        const isHome = teams.home?.team?.id === teamId;
        const opposingTeam = isHome ? teams.away : teams.home;

        const startingPitcherId = opposingTeam?.pitchers?.[0];
        if (!startingPitcherId) {
          return { success: false, error: 'Starting pitcher not available yet' };
        }

        return getPlayerDetails(startingPitcherId);
      } catch (error) {
        return { success: false, error: formatError(error) };
      }
    },
    (r) => r.success
  );
};

export const getBatterSplits = async (
  batterId: number
): Promise<ApiResult<BatterSplitEntry[]>> => {
  try {
    const year = new Date().getFullYear();
    const response = await api.get(
      `/people/${batterId}/stats?stats=statSplits&group=hitting&season=${year}&sitCodes=vl,vr,h,a`
    );

    const splits: Array<{
      split?: { code?: string; description?: string };
      stat?: MLBHittingStat;
    }> = response.data?.stats?.[0]?.splits ?? [];

    if (splits.length === 0) {
      return { success: false, error: 'No split data available' };
    }

    const DISPLAY_ORDER = ['h', 'a', 'vl', 'vr'];
    const entries: BatterSplitEntry[] = splits
      .filter((s) => s.split?.code)
      .sort((a, b) => DISPLAY_ORDER.indexOf(a.split!.code!) - DISPLAY_ORDER.indexOf(b.split!.code!))
      .map((s) => ({
        code: s.split!.code!,
        description: s.split!.description ?? s.split!.code!,
        atBats: s.stat?.atBats ?? 0,
        hits: s.stat?.hits ?? 0,
        homeRuns: s.stat?.homeRuns ?? 0,
        rbi: s.stat?.rbi ?? 0,
        strikeouts: s.stat?.strikeOuts ?? 0,
        walks: s.stat?.baseOnBalls ?? 0,
        avg: s.stat?.avg ?? '.000',
        obp: s.stat?.obp ?? '.000',
        slg: s.stat?.slg ?? '.000',
        ops: s.stat?.ops ?? '.000',
      }));

    return { success: true, data: entries };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

type GameLogStat = MLBHittingStat & { earnedRuns?: number; inningsPitched?: string };

const aggregateBatterGames = (games: GameLogStat[]): RecentBatterStats => ({
  ...calculateStats(sumHitting(games)),
  games: games.length,
});

const aggregatePitcherGames = (games: GameLogStat[]): RecentPitcherStats => {
  const sum = (value: (g: GameLogStat) => number | undefined) => games.reduce((total, g) => total + (value(g) ?? 0), 0);
  const outs = Math.round(sum((g) => parseIPtoDecimal(g.inningsPitched ?? '0')) * 3);
  const innings = outs / 3;
  const earnedRuns = sum((g) => g.earnedRuns);
  const walks = sum((g) => g.baseOnBalls);
  const hits = sum((g) => g.hits);

  return {
    games: games.length,
    inningsPitched: `${Math.floor(outs / 3)}.${outs % 3}`,
    earnedRuns,
    strikeouts: sum((g) => g.strikeOuts),
    walks,
    hits,
    era: innings > 0 ? ((earnedRuns / innings) * 9).toFixed(2) : NO_STAT,
    whip: innings > 0 ? ((walks + hits) / innings).toFixed(2) : NO_STAT,
  };
};

/** This season's games, newest first (MLB lists them oldest first). */
const getGameLog = async (playerId: number, group: 'hitting' | 'pitching'): Promise<ApiResult<GameLogStat[]>> => {
  try {
    const response = await api.get(
      `/people/${playerId}/stats?stats=gameLog&group=${group}&season=${new Date().getFullYear()}&gameType=R`
    );
    const splits: Array<{ stat: GameLogStat }> = response.data?.stats?.[0]?.splits ?? [];
    if (splits.length === 0) return { success: false, error: 'No game log data available' };
    return { success: true, data: splits.map((s) => s.stat).reverse() };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export const getBatterRecentForm = async (
  batterId: number
): Promise<ApiResult<{ l7: RecentBatterStats; l15: RecentBatterStats; l30: RecentBatterStats }>> => {
  const log = await getGameLog(batterId, 'hitting');
  if (!log.success) return log;
  const last = (n: number) => aggregateBatterGames(log.data.slice(0, n));
  return { success: true, data: { l7: last(7), l15: last(15), l30: last(30) } };
};

export const getPitcherRecentForm = async (
  pitcherId: number
): Promise<ApiResult<{ l3: RecentPitcherStats; l5: RecentPitcherStats; l10: RecentPitcherStats }>> => {
  const log = await getGameLog(pitcherId, 'pitching');
  if (!log.success) return log;
  const last = (n: number) => aggregatePitcherGames(log.data.slice(0, n));
  return { success: true, data: { l3: last(3), l5: last(5), l10: last(10) } };
};

const PITCH_NAMES: Record<string, string> = {
  FF: '4-Seam Fastball',
  SI: 'Sinker',
  FT: '2-Seam Fastball',
  FC: 'Cutter',
  FS: 'Splitter',
  SL: 'Slider',
  ST: 'Sweeper',
  SV: 'Slurve',
  CU: 'Curveball',
  KC: 'Knuckle Curve',
  CH: 'Changeup',
  SC: 'Screwball',
  KN: 'Knuckleball',
  EP: 'Eephus',
  FO: 'Forkball',
  CS: 'Slow Curve',
};

interface RawArsenalSplit {
  stat?: {
    type?: { code?: string; description?: string };
    percentage?: number;
    averageSpeed?: number;
  };
}

export const getPitcherArsenal = async (
  pitcherId: number
): Promise<ApiResult<PitcherArsenalPitch[]>> => {
  try {
    const year = new Date().getFullYear();
    let splits: RawArsenalSplit[] = [];
    for (const y of [year, year - 1]) {
      const response = await api.get(
        `/people/${pitcherId}/stats?stats=pitchArsenal&group=pitching&season=${y}`
      );
      splits = response.data?.stats?.[0]?.splits ?? [];
      if (splits.length > 0) break;
    }
    if (splits.length === 0) {
      return { success: false, error: 'No arsenal data available' };
    }

    const pitches: PitcherArsenalPitch[] = splits
      .filter((s) => s.stat?.type?.code)
      .map((s) => {
        const code = s.stat!.type!.code!;
        return {
          pitchCode: code,
          pitchName: PITCH_NAMES[code] ?? s.stat!.type!.description ?? code,
          usagePct: s.stat?.percentage ?? 0,
          avgVelocity: s.stat?.averageSpeed ?? 0,
        };
      })
      .filter((p) => p.usagePct > 0)
      .sort((a, b) => b.usagePct - a.usagePct);

    return { success: true, data: pitches };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

/** MLB's hitting `pitchArsenal` no longer includes AVG/AB; derive from `pitchLog` (Statcast pitch rows). */
const PITCH_LOG_TIMEOUT_MS = 28000;

const NON_SWING_EVENTS = new Set([
  'ball',
  'called_strike',
  'blocked_ball',
  'hit_by_pitch',
  'intent_ball',
  'pitchout',
  'automatic_ball',
  'automatic_strike',
]);

interface PitchLogSplitRow {
  game?: { gamePk?: number };
  stat?: {
    play?: {
      pitchNumber?: number;
      atBatNumber?: number;
      details?: {
        type?: { code?: string; description?: string };
        isAtBat?: boolean;
        isBaseHit?: boolean;
        event?: string;
      };
    };
  };
}

const aggregatePitchLogToPitchTypeStats = (splits: PitchLogSplitRow[]): PitchTypeStats[] => {
  const labelByCode = new Map<string, string>();
  for (const row of splits) {
    const t = row.stat?.play?.details?.type;
    if (t?.code && t.description && !labelByCode.has(t.code)) {
      labelByCode.set(t.code, t.description);
    }
  }

  const lastPitchByAb = new Map<string, { pn: number; row: PitchLogSplitRow }>();

  for (const row of splits) {
    const play = row.stat?.play;
    if (!play) continue;
    const gamePk = row.game?.gamePk;
    const abn = play.atBatNumber;
    if (gamePk == null || abn == null) continue;
    const pn = play.pitchNumber ?? 0;
    const key = `${gamePk}-${abn}`;
    const prev = lastPitchByAb.get(key);
    if (!prev || pn > prev.pn) {
      lastPitchByAb.set(key, { pn, row });
    }
  }

  const abHits = new Map<string, { ab: number; hits: number }>();
  for (const { row } of lastPitchByAb.values()) {
    const det = row.stat?.play?.details;
    if (!det?.isAtBat) continue;
    const code = det.type?.code;
    if (!code) continue;
    const cur = abHits.get(code) ?? { ab: 0, hits: 0 };
    cur.ab += 1;
    if (det.isBaseHit) cur.hits += 1;
    abHits.set(code, cur);
  }

  const swingWhiff = new Map<string, { swings: number; whiffs: number }>();
  for (const row of splits) {
    const det = row.stat?.play?.details;
    if (!det?.type?.code) continue;
    const code = det.type.code;
    const ev = det.event ?? '';
    if (NON_SWING_EVENTS.has(ev)) continue;
    const sw = swingWhiff.get(code) ?? { swings: 0, whiffs: 0 };
    sw.swings += 1;
    if (ev === 'swinging_strike') sw.whiffs += 1;
    swingWhiff.set(code, sw);
  }

  const codes = new Set<string>([...abHits.keys(), ...swingWhiff.keys()]);
  const out: PitchTypeStats[] = [];

  for (const code of codes) {
    const ah = abHits.get(code) ?? { ab: 0, hits: 0 };
    const sw = swingWhiff.get(code) ?? { swings: 0, whiffs: 0 };
    const avg =
      ah.ab > 0
        ? (ah.hits / ah.ab).toFixed(3).replace(/^0/, '')
        : '.000';
    const whiffRate =
      sw.swings > 0 ? ((sw.whiffs / sw.swings) * 100).toFixed(0) + '%' : '0%';

    out.push({
      pitchCode: code,
      pitchType: PITCH_NAMES[code] ?? labelByCode.get(code) ?? code,
      atBats: ah.ab,
      hits: ah.hits,
      avg,
      whiffs: sw.whiffs,
      swings: sw.swings,
      whiffRate,
    });
  }

  return out.sort((a, b) => b.atBats - a.atBats);
};

export const getBatterVsPitchType = async (
  batterId: number
): Promise<ApiResult<PitchTypeStats[]>> => {
  try {
    const year = new Date().getFullYear();
    const endDate = mlbToday();
    const startDate = `${year}-02-20`;

    const response = await api.get(
      `/people/${batterId}/stats?stats=pitchLog&group=hitting&season=${year}&gameType=R&startDate=${startDate}&endDate=${endDate}`,
      { timeout: PITCH_LOG_TIMEOUT_MS }
    );

    const splits: PitchLogSplitRow[] = response.data?.stats?.[0]?.splits ?? [];
    if (splits.length === 0) {
      return { success: false, error: 'No batter pitch data available' };
    }

    const stats = aggregatePitchLogToPitchTypeStats(splits);
    if (stats.length === 0) {
      return { success: false, error: 'No batter pitch data available' };
    }

    return { success: true, data: stats };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export const getPitchArsenalMatchup = async (
  pitcherId: number,
  batterId: number
): Promise<ApiResult<PitchArsenalMatchup[]>> => {
  const [arsenalResult, batterResult] = await Promise.all([
    getPitcherArsenal(pitcherId),
    getBatterVsPitchType(batterId),
  ]);

  if (!arsenalResult.success) {
    return { success: false, error: arsenalResult.error };
  }

  const batterMap: Record<string, PitchTypeStats> = {};
  if (batterResult.success) {
    batterResult.data.forEach((s) => {
      batterMap[s.pitchCode] = s;
    });
  }

  const matchups: PitchArsenalMatchup[] = arsenalResult.data.map((pitch) => ({
    pitcher: pitch,
    batterStats: batterMap[pitch.pitchCode],
  }));

  return { success: true, data: matchups };
};

export interface SprayChartData {
  leftField: number;
  leftCenterField: number;
  centerField: number;
  rightCenterField: number;
  rightField: number;
  total: number;
}

export const getBatterSprayChart = async (
  batterId: number
): Promise<ApiResult<SprayChartData>> => {
  try {
    const year = new Date().getFullYear();
    const response = await api.get(
      `/people/${batterId}/stats?stats=sprayChart&group=hitting&season=${year}&gameType=R`
    );
    const stat = response.data?.stats?.[0]?.splits?.[0]?.stat;
    if (!stat) {
      return { success: false, error: 'No spray chart data available' };
    }

    const lf = stat.leftField ?? 0;
    const lcf = stat.leftCenterField ?? 0;
    const cf = stat.centerField ?? 0;
    const rcf = stat.rightCenterField ?? 0;
    const rf = stat.rightField ?? 0;
    const total = lf + lcf + cf + rcf + rf;
    if (total === 0) {
      return { success: false, error: 'No spray chart data available' };
    }

    return {
      success: true,
      data: { leftField: lf, leftCenterField: lcf, centerField: cf, rightCenterField: rcf, rightField: rf, total },
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export const getBatterHotZones = async (
  batterId: number
): Promise<ApiResult<HotZone[]>> => {
  try {
    const year = new Date().getFullYear();
    let result: HotZone[] = [];

    for (const y of [year, year - 1]) {
      const response = await api.get(
        `/people/${batterId}/stats?stats=hotColdZones&group=hitting&season=${y}`
      );

      const splits: Array<{ stat?: { name?: string; zones?: HotZone[] } }> =
        response.data?.stats?.[0]?.splits ?? [];
      if (splits.length === 0) continue;

      // One split per metric.
      const avgSplit = splits.find((s) => s.stat?.name === 'battingAverage') ?? splits[0];
      const zones = avgSplit?.stat?.zones ?? [];

      if (zones.length > 0) {
        result = zones;
        break;
      }
    }

    if (result.length === 0) {
      return { success: false, error: 'No hot zone data available' };
    }

    return {
      success: true,
      data: result.map((z) => ({ zone: z.zone, value: z.value ?? '0' })),
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export interface UmpireStats {
  name: string;
  games: number;
  accuracyPct: number;       // overall_accuracy_wmean
  consistencyPct: number;    // consistency_wmean
  runImpact: number;         // total_run_impact_mean — avg runs affected per game
  accuracyRating: 'accurate' | 'average' | 'erratic';
}

export const getUmpireStats = async (gameId: number): Promise<ApiResult<UmpireStats>> => {
  try {
    const scheduleRes = await api.get(
      `/schedule?gamePks=${gameId}&hydrate=officials`
    );
    const game = scheduleRes.data?.dates?.[0]?.games?.[0];
    const officials: Array<{ official: { fullName: string }; officialType: string }> =
      game?.officials ?? [];
    const hpUmpire = officials.find((o) => o.officialType === 'Home Plate');
    if (!hpUmpire) {
      return { success: false, error: 'Home plate umpire not yet assigned' };
    }
    const umpireName = hpUmpire.official.fullName;

    // Career stats from umpscorecards, through our own /api/umpires function.
    const umpRes = await axios.create({ timeout: 25000 }).get(
      `${SERVER_API_BASE_URL}/api/umpires`
    );
    const rows: Array<{
      umpire: string;
      n: number;
      overall_accuracy_wmean: number;
      consistency_wmean: number;
      total_run_impact_mean: number;
    }> = umpRes.data?.rows ?? [];

    if (rows.length === 0) {
      return { success: false, error: 'Umpire stats unavailable' };
    }

    // Match by last name + first initial
    const [firstName, ...rest] = umpireName.split(' ');
    const lastName = rest.join(' ').toLowerCase();
    const firstInitial = firstName[0]?.toLowerCase();

    const match = rows.find((r) => {
      const parts = r.umpire.toLowerCase().split(' ');
      const rLast = parts.slice(1).join(' ');
      const rFirst = parts[0]?.[0];
      return rLast === lastName && rFirst === firstInitial;
    });

    if (!match) {
      return { success: false, error: `No stats found for ${umpireName}` };
    }

    const accuracyPct = match.overall_accuracy_wmean;
    const consistencyPct = match.consistency_wmean;
    const runImpact = match.total_run_impact_mean;

    // Accuracy says how often calls are right, not whether the zone favors pitchers or hitters.
    const accuracyRating: UmpireStats['accuracyRating'] =
      accuracyPct >= 94.5 ? 'accurate' : accuracyPct < 93.0 ? 'erratic' : 'average';

    return {
      success: true,
      data: {
        name: match.umpire,
        games: match.n,
        accuracyPct,
        consistencyPct,
        runImpact,
        accuracyRating,
      },
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export interface GameWeather {
  tempF: number;
  windSpeedMph: number;
  windDirectionDeg: number;
  windDirectionLabel: string;
  precipProbability: number;  // 0–100
  isDome: boolean;
  parkName: string;
  impact: 'pitcher-friendly' | 'neutral' | 'hitter-friendly' | 'rain-risk';
  impactDetail: string;
}

const degToCompass = (deg: number): string => {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
};

const localDateAndHour = (instant: Date, timeZone: string): { date: string; hour: number } => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, hour: Number(part('hour')) };
};

export const getGameWeather = async (
  homeTeamId: number,
  firstPitch: string // ISO timestamp
): Promise<ApiResult<GameWeather>> => {
  try {
    const park = BALLPARK_INFO[homeTeamId];

    if (!park) {
      return { success: false, error: 'No ballpark data for this team' };
    }

    if (park.dome) {
      return {
        success: true,
        data: {
          tempF: 72,
          windSpeedMph: 0,
          windDirectionDeg: 0,
          windDirectionLabel: 'N/A',
          precipProbability: 0,
          isDome: true,
          parkName: park.name,
          impact: 'neutral',
          impactDetail: 'Indoor stadium — weather has no effect',
        },
      };
    }

    const { date, hour } = localDateAndHour(new Date(firstPitch), park.timezone);

    const response = await axios.create({ timeout: 8000 }).get(
      `https://api.open-meteo.com/v1/forecast?latitude=${park.lat}&longitude=${park.lng}` +
      `&hourly=temperature_2m,windspeed_10m,winddirection_10m,precipitation_probability` +
      `&wind_speed_unit=mph&temperature_unit=fahrenheit&start_date=${date}&end_date=${date}&timezone=${encodeURIComponent(park.timezone)}`
    );

    const hourly = response.data?.hourly;
    if (!hourly) {
      return { success: false, error: 'Weather data unavailable' };
    }

    const tempF = Math.round(hourly.temperature_2m?.[hour] ?? 72);
    const windSpeedMph = Math.round(hourly.windspeed_10m?.[hour] ?? 0);
    const windDirectionDeg = hourly.winddirection_10m?.[hour] ?? 0;
    const precipProbability = hourly.precipitation_probability?.[hour] ?? 0;
    const windDirectionLabel = degToCompass(windDirectionDeg);

    let impact: GameWeather['impact'] = 'neutral';
    let impactDetail = 'Neutral conditions';

    if (precipProbability >= 40) {
      impact = 'rain-risk';
      impactDetail = `${precipProbability}% chance of rain — possible delay`;
    } else if (tempF <= 48 && windSpeedMph >= 10) {
      impact = 'pitcher-friendly';
      impactDetail = `Cold (${tempF}°F) + wind ${windSpeedMph} mph ${windDirectionLabel} — ball dies in cold air`;
    } else if (tempF <= 50) {
      impact = 'pitcher-friendly';
      impactDetail = `Cold weather (${tempF}°F) suppresses offense`;
    } else if (tempF >= 85 && windSpeedMph >= 10) {
      impact = 'hitter-friendly';
      impactDetail = `Hot (${tempF}°F) + ${windSpeedMph} mph wind — ideal for long balls`;
    } else if (windSpeedMph >= 15) {
      impact = 'neutral';
      impactDetail = `Gusty ${windSpeedMph} mph from ${windDirectionLabel} — impacts fly balls`;
    } else if (tempF >= 82) {
      impact = 'hitter-friendly';
      impactDetail = `Warm weather (${tempF}°F) — ball carries well`;
    }

    return {
      success: true,
      data: { tempF, windSpeedMph, windDirectionDeg, windDirectionLabel, precipProbability, isDome: false, parkName: park.name, impact, impactDetail },
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export const getTeamBullpenFatigue = async (
  teamId: number,
  teamName: string,
  starterPitcherId?: number
): Promise<ApiResult<TeamBullpenStatus>> => {
  try {
    const today = mlbToday();
    const lookbackDate = dateNDaysAgo(7);

    const pitcherResult = await getTeamPitchers(teamId);
    if (!pitcherResult.success) return pitcherResult;

    const relievers = pitcherResult.data.filter((p) => p.id !== starterPitcherId);
    const gameLogResults = await Promise.all(
      relievers.map((p) =>
        api
          .get(
            `/people/${p.id}/stats?stats=gameLog&group=pitching&startDate=${lookbackDate}&endDate=${today}&gameType=R`
          )
          .then((r) => ({ pitcher: p, splits: r.data?.stats?.[0]?.splits ?? [] }))
          .catch(() => null)
      )
    );
    const loaded = gameLogResults.filter((r) => r !== null);
    if (loaded.length === 0) {
      return { success: false, error: 'Could not fetch pitching logs' };
    }
    // Anyone who started a game this week is in the rotation, not the bullpen.
    const bullpen = loaded.filter(
      ({ splits }) => !splits.some((s: { stat?: { gamesStarted?: number } }) => (s.stat?.gamesStarted ?? 0) > 0)
    );

    const worked = bullpen.filter(({ splits }) => splits.length > 0);
    const pitchers = worked.map(({ pitcher, splits }): BullpenPitcherStatus => {
      const lastOuting = [...splits].sort((a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date))[0];
      const daysRest = Math.round((Date.parse(today) - Date.parse(lastOuting.date)) / 86_400_000);
      const numberOfPitches = lastOuting.stat?.numberOfPitches ?? 0;
      const limited = daysRest === 2 || (daysRest === 3 && numberOfPitches >= 25);
      return {
        playerId: pitcher.id,
        fullName: pitcher.fullName,
        daysRest,
        inningsPitched: lastOuting.stat?.inningsPitched ?? '0.0',
        numberOfPitches,
        status: daysRest <= 1 ? 'unavailable' : limited ? 'limited' : 'available',
      };
    });
    const order = { unavailable: 0, limited: 1, available: 2 };
    pitchers.sort((a, b) => order[a.status] - order[b.status] || a.daysRest - b.daysRest);

    return {
      success: true,
      data: {
        teamId,
        teamName,
        pitchers,
        restedCount: bullpen.length - worked.length,
        uncheckedCount: gameLogResults.length - loaded.length,
      },
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export const getLiveScores = async (): Promise<ApiResult<LiveGame[]>> => {
  const today = mlbToday();
  return withCacheAndDedupe(
    `liveScores:${today}`,
    12_000,
    async () => {
      try {
        const response = await api.get(
          `/schedule?sportId=1&date=${today}&hydrate=linescore,team,probablePitcher`
        );

        type Pitcher = { id: number; fullName: string };
        type Side = { team: { id: number; name: string }; score?: number; probablePitcher?: Pitcher };
        type Line = { runs?: number; hits?: number; errors?: number };
        interface ScheduleGame {
          gamePk: number;
          gameDate: string;
          status: LiveGame['status'];
          teams: { home: Side; away: Side };
          linescore?: {
            currentInning?: number;
            currentInningOrdinal?: string;
            isTopInning?: boolean;
            outs?: number;
            teams?: { home?: Line; away?: Line };
          };
        }
        const team = ({ team: t }: Side) => ({ id: t.id, name: t.name });
        const pitcher = ({ probablePitcher: p }: Side) => p && { id: p.id, fullName: p.fullName };

        const dates = response.data?.dates ?? [];
        const scheduleGames: ScheduleGame[] = dates.flatMap(
          (d: { games?: ScheduleGame[] }) => d.games ?? []
        );
        const games: LiveGame[] = scheduleGames.map((g) => {
          const ls = g.linescore;
          return {
            gamePk: g.gamePk,
            gameDate: g.gameDate,
            status: g.status,
            homeTeam: team(g.teams.home),
            awayTeam: team(g.teams.away),
            homeScore: ls?.teams?.home?.runs ?? g.teams.home.score ?? 0,
            awayScore: ls?.teams?.away?.runs ?? g.teams.away.score ?? 0,
            homeHits: ls?.teams?.home?.hits ?? null,
            awayHits: ls?.teams?.away?.hits ?? null,
            homeErrors: ls?.teams?.home?.errors ?? null,
            awayErrors: ls?.teams?.away?.errors ?? null,
            currentInning: ls?.currentInning ?? null,
            currentInningOrdinal: ls?.currentInningOrdinal ?? null,
            inningHalf: ls?.isTopInning == null ? null : ls.isTopInning ? 'top' : 'bottom',
            outs: ls?.outs ?? null,
            homeProbablePitcher: pitcher(g.teams.home),
            awayProbablePitcher: pitcher(g.teams.away),
          };
        });

        return { success: true, data: games };
      } catch (error) {
        return { success: false, error: formatError(error) };
      }
    },
    (r) => r.success
  );
};

const calculatePitcherStats = (stats: Record<string, unknown>): PitcherSeasonStats => {
  const hr  = typeof stats.homeRuns   === 'number' ? stats.homeRuns   : 0;
  const hbp = typeof stats.hitBatsmen === 'number' ? stats.hitBatsmen
            : typeof stats.hitByPitch === 'number' ? stats.hitByPitch : 0;
  const k   = (stats.strikeOuts as number) ?? 0;
  const bb  = (stats.baseOnBalls as number) ?? 0;
  const ip  = parseIPtoDecimal((stats.inningsPitched as string) ?? '0.0');

  // FIP = (13×HR + 3×(BB+HBP) - 2×K) / IP + 3.17  (FIP constant ~3.17 for current era)
  const fipNum = ip >= 10 ? (13 * hr + 3 * (bb + hbp) - 2 * k) / ip + 3.17 : null;

  return {
    era:           formatRate(stats.era),
    whip:          formatRate(stats.whip),
    strikeouts:    k,
    walks:         bb,
    inningsPitched:(stats.inningsPitched as string) ?? '0.0',
    gamesStarted:  (stats.gamesStarted as number) ?? 0,
    gamesPlayed:   typeof stats.gamesPlayed === 'number' ? stats.gamesPlayed : undefined,
    wins:          typeof stats.wins   === 'number' ? stats.wins   : undefined,
    losses:        typeof stats.losses === 'number' ? stats.losses : undefined,
    saves:         typeof stats.saves  === 'number' ? stats.saves  : undefined,
    fip:           fipNum !== null && fipNum > 0 ? fipNum.toFixed(2) : undefined,
  };
};

export const getBatterSeasonStats = async (
  batterId: number
): Promise<ApiResult<{ player: Player; stats: MatchupStats }>> => {
  try {
    const [playerRes, statsRes] = await Promise.all([
      api.get<MLBPlayerResponse>(`/people/${batterId}`),
      api.get<MLBStatsResponse>(`/people/${batterId}/stats?stats=season&group=hitting`),
    ]);

    const personData = playerRes.data?.people?.[0];
    if (!personData) {
      return { success: false, error: 'Player not found' };
    }

    const raw = statsRes.data?.stats?.[0]?.splits?.[0]?.stat;

    return {
      success: true,
      data: {
        player: toPlayer(personData),
        stats: calculateStats(raw ?? {}),
      },
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export const getPitcherSeasonStats = async (
  pitcherId: number
): Promise<ApiResult<{ player: Player; stats: PitcherSeasonStats }>> => {
  try {
    const [playerRes, statsRes] = await Promise.all([
      api.get<MLBPlayerResponse>(`/people/${pitcherId}`),
      api.get(`/people/${pitcherId}/stats?stats=season&group=pitching`),
    ]);

    const personData = playerRes.data?.people?.[0];
    if (!personData) return { success: false, error: 'Pitcher not found' };

    const statSplit = statsRes.data?.stats?.[0]?.splits?.[0]?.stat;

    return {
      success: true,
      data: {
        player: toPlayer(personData),
        stats: statSplit
          ? calculatePitcherStats(statSplit)
          : { era: NO_STAT, whip: NO_STAT, strikeouts: 0, walks: 0, inningsPitched: '0.0', gamesStarted: 0 },
      },
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

const LEAGUE_AVG_OPS  = 0.720;
const LEAGUE_AVG_ERA  = 4.50;
const LEAGUE_AVG_WHIP = 1.25;
const LEAGUE_AVG_K9   = 8.5;

// Multi-year park run factors (>1 = hitter-friendly, <1 = pitcher-friendly)
const PARK_FACTORS: Record<number, number> = {
  115: 1.12, // COL - Coors Field
  113: 1.06, // CIN - Great American Ball Park
  108: 1.05, // LAA - Angel Stadium
  116: 1.04, // DET - Comerica Park
  144: 1.04, // ATL - Truist Park
  111: 1.03, // BOS - Fenway Park
  142: 1.03, // MIN - Target Field
  147: 1.02, // NYY - Yankee Stadium
  112: 1.02, // CHC - Wrigley Field
  143: 1.01, // PHI - Citizens Bank Park
  121: 1.01, // NYM - Citi Field
  118: 1.01, // KC - Kauffman Stadium
  110: 1.00, // BAL - Camden Yards
  117: 1.00, // HOU - Daikin Park
  138: 0.99, // STL - Busch Stadium
  134: 0.99, // PIT - PNC Park
  114: 0.99, // CLE - Progressive Field
  158: 0.99, // MIL - American Family Field
  120: 0.98, // WSH - Nationals Park
  141: 0.98, // TOR - Rogers Centre
  133: 1.06, // ATH - Sutter Health Park (second-highest for runs in 2025, one season of data)
  146: 0.97, // MIA - LoanDepot Park
  136: 0.97, // SEA - T-Mobile Park
  145: 0.97, // CWS - Rate Field
  109: 0.97, // ARI - Chase Field
  140: 0.97, // TEX - Globe Life Field
  137: 0.96, // SF - Oracle Park
  139: 0.96, // TB - Tropicana Field
  119: 0.96, // LAD - Dodger Stadium
  135: 0.95, // SD - Petco Park
};

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

/** "123.2" means 123 innings and 2 outs. */
export const parseIPtoDecimal = (ip: string): number => {
  const parts = (ip ?? '0').toString().split('.');
  const full   = parseInt(parts[0] ?? '0', 10) || 0;
  const thirds = parseInt(parts[1] ?? '0', 10) || 0;
  return full + thirds / 3;
};

/**
 * MLB's schedule date for "today". Uses Pacific time, so West Coast games still in progress after midnight
 * Eastern stay on the board, and the date is the same wherever the device is.
 */
export const mlbToday = (now: Date = new Date()): string => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
};

const dateNDaysAgo = (n: number): string => {
  const date = new Date(`${mlbToday()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - n);
  return date.toISOString().slice(0, 10);
};

/**
 * byDateRange returns a row per team plus a combined row with no team. Prefer the combined one, so a
 * player traded inside the window is not judged on only one of his teams.
 */
const combinedSplit = <T extends object>(splits: T[] | undefined): T | undefined =>
  splits?.find((s) => !(s as { team?: unknown }).team) ?? splits?.[0];

/** A stat as a number, or the fallback when MLB has none ('-.--', missing). Zero is a real value. */
const statOr = (value: string | undefined, fallback: number): number => {
  const n = parseFloat(value ?? '');
  return Number.isFinite(n) ? n : fallback;
};

const NO_STAT = '—';
const formatRate = (value: unknown): string => {
  const n = parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n.toFixed(2) : NO_STAT;
};

// Combined pitcher quality factor using FIP when available, otherwise ERA
// FIP removes defense luck: (13×HR + 3×(BB+HBP) - 2×K) / IP + 3.17
// Weights: FIP(35%) + ERA(20%) + WHIP(25%) + K9(20%), or ERA(50%)+WHIP(30%)+K9(20%) without FIP
// Blended with recent ERA from last few starts (40% weight)
const computePitcherFactor = (stats: PitcherSeasonStats, recentEra?: string): number => {
  const era  = statOr(stats.era, LEAGUE_AVG_ERA);
  const whip = statOr(stats.whip, LEAGUE_AVG_WHIP);
  const ip   = parseIPtoDecimal(stats.inningsPitched);
  const k9   = ip > 0 ? (stats.strikeouts / ip) * 9 : LEAGUE_AVG_K9;

  const eraF  = clamp(LEAGUE_AVG_ERA  / era,  0.6, 1.8);
  const whipF = clamp(LEAGUE_AVG_WHIP / whip, 0.6, 1.8);
  const k9F   = clamp(k9 / LEAGUE_AVG_K9,     0.7, 1.35);

  let seasonFactor: number;
  if (stats.fip) {
    const fip  = Math.max(statOr(stats.fip, LEAGUE_AVG_ERA), 0);
    const fipF = clamp(LEAGUE_AVG_ERA / fip, 0.6, 1.8);
    // FIP(35%) + ERA(20%) + WHIP(25%) + K9(20%)
    seasonFactor = 0.35 * fipF + 0.20 * eraF + 0.25 * whipF + 0.20 * k9F;
  } else {
    // Fallback: ERA(50%) + WHIP(30%) + K9(20%)
    seasonFactor = 0.50 * eraF + 0.30 * whipF + 0.20 * k9F;
  }

  if (recentEra) {
    // A scoreless window is 0.00, which the clamp below caps like any other excellent ERA.
    const recentEraNum = parseFloat(recentEra);
    const recentEraF   = clamp(LEAGUE_AVG_ERA / recentEraNum, 0.6, 1.8);
    // 60% full-season composite, 40% recent ERA
    return 0.60 * seasonFactor + 0.40 * recentEraF;
  }

  return seasonFactor;
};

// Sigmoid-based live win expectancy from home team's perspective
const liveWinExpectancy = (
  homeScore: number,
  awayScore: number,
  inning: number,
  isTopHalf: boolean,
): number => {
  const scoreDiff    = homeScore - awayScore;
  // The home team still has its half to bat in the bottom of an inning, extra innings included.
  const inningsLeft  = Math.max(9 - inning, 0) + (isTopHalf ? 1 : 0.5);
  // A lead's value grows with the square root of the innings left. 1.2 puts a home team down one in the
  // bottom of the 9th near 15% and up one entering the 9th near 77%.
  const k = 1.2 / Math.sqrt(inningsLeft);
  return clamp(1 / (1 + Math.exp(-k * scoreDiff)), 0.01, 0.99);
};

const platoonTag = (
  batCode: string | undefined,
  pitchCode: string | undefined
): BatterPredictionItem['platoonAdvantage'] => {
  if (!batCode || !pitchCode) return 'neutral';
  if (batCode === 'S') return 'switch';
  if (batCode !== pitchCode) return 'advantage';
  return 'disadvantage';
};

const platoonMultiplier = (tag: BatterPredictionItem['platoonAdvantage']): number => {
  switch (tag) {
    case 'advantage': return 1.05;
    case 'disadvantage': return 0.95;
    case 'switch': return 1.02;
    default: return 1.0;
  }
};

type HydratedBatter = MLBPerson & Partial<MLBStatsResponse>;

/** Bio and season hitting line for a whole lineup in one request. Empty if it fails; callers fall back. */
const fetchBatterBatch = async (ids: number[]): Promise<Map<number, HydratedBatter>> => {
  if (ids.length === 0) return new Map();
  try {
    const res = await api.get<{ people: HydratedBatter[] }>(
      `/people?personIds=${ids.join(',')}&hydrate=stats(type=season,group=hitting)`
    );
    return new Map((res.data?.people ?? []).map((p) => [p.id, p]));
  } catch {
    return new Map();
  }
};

const fetchBatterPredictionStats = async (
  batter: { id: number; fullName: string },
  opposingPitcherId: number | undefined,
  opposingPitchHand: string | undefined,
  lineupBatch: Promise<Map<number, HydratedBatter>>
): Promise<BatterPredictionItem> => {
  try {
    const today       = mlbToday();
    const start15     = dateNDaysAgo(15);

    const [seasonRes, playerRes, recentRes] = await Promise.all([
      lineupBatch.then((batch): { data: MLBStatsResponse } | Promise<{ data: MLBStatsResponse }> => {
        const hit = batch.get(batter.id);
        // No season line in the batch: ask for this batter alone rather than assume league average.
        return hit?.stats?.[0]?.splits?.length
          ? { data: { stats: hit.stats } }
          : api.get<MLBStatsResponse>(`/people/${batter.id}/stats?stats=season&group=hitting`);
      }),
      lineupBatch.then((batch): { data: MLBPlayerResponse } | Promise<{ data: MLBPlayerResponse }> => {
        const hit = batch.get(batter.id);
        return hit ? { data: { people: [hit] } } : api.get<MLBPlayerResponse>(`/people/${batter.id}`);
      }),
      api.get<MLBStatsResponse>(
        `/people/${batter.id}/stats?stats=byDateRange&group=hitting&startDate=${start15}&endDate=${today}&gameType=R`
      ),
    ]) as [{ data: MLBStatsResponse }, { data: MLBPlayerResponse }, { data: MLBStatsResponse }];

    const personData = playerRes.data?.people?.[0];
    const batSide    = personData?.batSide;

    // Season OPS
    const seasonStat = seasonRes.data?.stats?.[0]?.splits?.[0]?.stat;
    let seasonOPS = LEAGUE_AVG_OPS;
    if (seasonStat) {
      const calc = calculateStats(seasonStat);
      const ops  = parseFloat(calc.ops);
      if ((seasonStat.atBats ?? 0) > 0 && Number.isFinite(ops)) seasonOPS = ops;
    }

    // Recent 15-day OPS
    const recentSplit = combinedSplit(recentRes.data?.stats?.[0]?.splits);
    // undefined = too little recent data; 0 is a real result (a hitless stretch)
    let recentOPS: number | undefined;
    let recentGames = 0;
    if (recentSplit?.stat) {
      const calc = calculateStats(recentSplit.stat);
      const ops  = parseFloat(calc.ops);
      recentGames = recentSplit.stat.gamesPlayed ?? 0;
      if ((recentSplit.stat.atBats ?? 0) > 0 && recentGames >= 3 && Number.isFinite(ops)) recentOPS = ops;
    }

    // H2H — career totals vs this pitcher (same aggregation as MatchupDetail career table)
    let h2hOPS = 0;
    let h2hAtBats = 0;
    let h2hPlateAppearances = 0;
    if (opposingPitcherId) {
      const res = await api.get<MLBStatsResponse>(
        `/people/${batter.id}/stats?stats=vsPlayerTotal&opposingPlayerId=${opposingPitcherId}&group=hitting`
      ).catch(() => null);
      const splits = (res as { data: MLBStatsResponse } | null)?.data?.stats?.[0]?.splits ?? [];
      const combined = careerVsPitcher(splits);
      if (combined) {
        h2hAtBats = combined.atBats ?? 0;
        h2hPlateAppearances = combined.plateAppearances ?? 0;
        if (h2hAtBats > 0) {
          const calc = calculateStats(combined);
          h2hOPS = parseFloat(calc.ops) || 0;
        }
      }
    }

    // Blend: season + recent form + H2H (weight depends on availability)
    let effectiveOPS = seasonOPS;

    if (h2hAtBats >= 5 && recentOPS !== undefined) {
      effectiveOPS = seasonOPS * 0.35 + recentOPS * 0.25 + h2hOPS * 0.40;
    } else if (h2hAtBats >= 5) {
      effectiveOPS = seasonOPS * 0.50 + h2hOPS * 0.50;
    } else if (h2hAtBats >= 2 && recentOPS !== undefined) {
      effectiveOPS = seasonOPS * 0.45 + recentOPS * 0.30 + h2hOPS * 0.25;
    } else if (h2hAtBats >= 2) {
      effectiveOPS = seasonOPS * 0.75 + h2hOPS * 0.25;
    } else if (recentOPS !== undefined) {
      effectiveOPS = seasonOPS * 0.55 + recentOPS * 0.45;
    }

    const tag = platoonTag(batSide?.code, opposingPitchHand);
    effectiveOPS = clamp(effectiveOPS * platoonMultiplier(tag), 0.3, 1.5);

    return {
      id: batter.id,
      fullName: batter.fullName,
      batSide,
      seasonOPS,
      recentOPS,
      recentGames: recentGames   ? recentGames  : undefined,
      h2hOPS,
      h2hAtBats,
      h2hPlateAppearances,
      effectiveOPS,
      platoonAdvantage: tag,
    };
  } catch {
    return {
      id: batter.id,
      fullName: batter.fullName,
      seasonOPS:   LEAGUE_AVG_OPS,
      h2hOPS:      0,
      h2hAtBats:   0,
      h2hPlateAppearances: 0,
      effectiveOPS: LEAGUE_AVG_OPS,
      platoonAdvantage: 'neutral',
      failed: true,
    };
  }
};

// Share of plate appearances by batting order slot, relative to the average.
const BATTING_ORDER_WEIGHTS = [1.07, 1.05, 1.04, 1.02, 1.00, 0.98, 0.96, 0.95, 0.93];

const STANDINGS_TTL_MS = 5 * 60_000;

// League standings, shared by both teams in a prediction and by repeat predictions
const getStandings = (year: number): Promise<{ records?: unknown }> =>
  withCacheAndDedupe(`standings:${year}`, STANDINGS_TTL_MS, async () => {
    const res = await api.get(`/standings?leagueId=103,104&season=${year}&standingsTypes=regularSeason`);
    return res.data ?? {};
  });

const getTeamLastTenRecord = async (teamId: number): Promise<{ wins: number; losses: number } | null> => {
  try {
    const year = new Date().getFullYear();
    const standings = await getStandings(year);
    const divisions: Array<{ teamRecords?: Array<{
      team?: { id: number };
      records?: { splitRecords?: Array<{ type: string; wins: number; losses: number }> };
    }> }> = (standings.records as typeof divisions) ?? [];
    for (const division of divisions) {
      for (const tr of division.teamRecords ?? []) {
        if (tr.team?.id === teamId) {
          const last10 = tr.records?.splitRecords?.find((r) => r.type === 'lastTen');
          if (last10) return { wins: last10.wins, losses: last10.losses };
        }
      }
    }
    return null;
  } catch {
    return null;
  }
};

const buildTeamData = async (
  teamId: number,
  teamName: string,
  pitcherId: number | undefined,
  opposingPitcherId: number | undefined,
  lineup: LineupPlayer[]
): Promise<TeamPredictionData> => {
  const today   = mlbToday();
  const start21 = dateNDaysAgo(21);

  const [rosterResult, pitcherResult, pitcherRecentResult, staffResult] = await Promise.all([
    getTeamBatters(teamId),
    pitcherId ? getPitcherSeasonStats(pitcherId) : null,
    // Last 21 days (approx 4-5 starts) for pitcher recent ERA
    pitcherId
      ? api.get(
          `/people/${pitcherId}/stats?stats=byDateRange&group=pitching&startDate=${start21}&endDate=${today}&gameType=R`
        ).catch(() => null)
      : null,
    getTeamPitchingStats(teamId),
  ]);

  // Use actual game lineup (batting order) if available, otherwise fall back to roster
  const batters: Array<{ id: number; fullName: string }> =
    lineup.length > 0
      ? lineup.map((p) => ({ id: p.playerId, fullName: p.fullName }))
      : rosterResult.success ? rosterResult.data.slice(0, 9) : [];
  const pitcherData = pitcherResult?.success ? pitcherResult.data : null;

  const recentStat = combinedSplit(
    pitcherRecentResult?.data?.stats?.[0]?.splits as
      | Array<{ team?: unknown; stat?: { era?: string; inningsPitched?: string } }>
      | undefined
  )?.stat;
  const pitcherRecentEra =
    parseIPtoDecimal(recentStat?.inningsPitched ?? '0') > 0 && Number.isFinite(parseFloat(recentStat?.era ?? ''))
      ? recentStat?.era
      : undefined;

  const pitchHand = pitcherData?.player?.pitchHand?.code;

  const lineupBatch = fetchBatterBatch(batters.map((b) => b.id));
  const batterItems = await Promise.all(
    batters.map((b) => fetchBatterPredictionStats(b, opposingPitcherId, pitchHand, lineupBatch))
  );

  // Top-of-order slots see more plate appearances. A roster fallback has no order to weight by.
  const weights = batterItems.map((_, i) => (lineup.length ? BATTING_ORDER_WEIGHTS[i] ?? 1 : 1));
  const offensiveScore = batterItems.length
    ? batterItems.reduce((sum, b, i) => sum + b.effectiveOPS * weights[i], 0) / weights.reduce((a, b) => a + b, 0)
    : LEAGUE_AVG_OPS;

  return {
    teamId,
    teamName,
    pitcher:           pitcherData?.player ?? null,
    pitcherStats:      pitcherData?.stats ?? null,
    pitcherRecentEra,
    batters:           batterItems,
    offensiveScore,
    staffStats:        staffResult,
    missingData:
      batterItems.length === 0 || batterItems.some((b) => b.failed) || (pitcherId != null && !pitcherData),
  };
};

const extractLineupFromSide = (players: Record<string, {
  person: { id: number; fullName: string };
  position?: { abbreviation: string };
  battingOrder?: string;
}>): LineupPlayer[] =>
  Object.values(players)
    .filter((p) => p.battingOrder && parseInt(p.battingOrder) % 100 === 0)
    .sort((a, b) => parseInt(a.battingOrder!) - parseInt(b.battingOrder!))
    .map((p) => ({
      battingOrder: parseInt(p.battingOrder!) / 100,
      playerId: p.person.id,
      fullName: p.person.fullName,
      position: p.position?.abbreviation ?? '?',
    }));

export const getGameLineup = async (
  gameId: number
): Promise<{ home: LineupPlayer[]; away: LineupPlayer[] }> => {
  // A failed request rejects inside the cache, so it is retried next time rather than kept as "no lineup".
  return withCacheAndDedupe(`gameLineup:${gameId}`, 45_000, async () => {
    const res = await api.get(`/game/${gameId}/boxscore`);
    const teams = res.data?.teams;
    return {
      home: teams?.home?.players ? extractLineupFromSide(teams.home.players) : [],
      away: teams?.away?.players ? extractLineupFromSide(teams.away.players) : [],
    };
  }).catch(() => ({ home: [], away: [] }));
};

export const getTeamPitchingStats = async (teamId: number): Promise<TeamStaffStats | null> => {
  try {
    const [pitchRes, hitRes] = await Promise.all([
      api.get(`/teams/${teamId}/stats?stats=season&group=pitching&gameType=R`),
      api.get(`/teams/${teamId}/stats?stats=season&group=hitting&gameType=R`).catch(() => null),
    ]);
    const pitchSplit = pitchRes.data?.stats?.[0]?.splits?.[0]?.stat;
    if (!pitchSplit) return null;
    const hitSplit = hitRes?.data?.stats?.[0]?.splits?.[0]?.stat;
    const games = pitchSplit.gamesPlayed ?? hitSplit?.gamesPlayed ?? 1;
    return {
      era:         formatRate(pitchSplit.era),
      whip:        formatRate(pitchSplit.whip),
      strikeouts:  pitchSplit.strikeOuts  ?? 0,
      walks:       pitchSplit.baseOnBalls ?? 0,
      raPerGame:   games > 0 ? (pitchSplit.runs ?? 0) / games : undefined,
      rsPerGame:   hitSplit && games > 0 ? (hitSplit.runs ?? 0) / games : undefined,
    };
  } catch {
    return null;
  }
};

export const predictGame = async (params: {
  homeTeamId: number;
  homeTeamName: string;
  awayTeamId: number;
  awayTeamName: string;
  homePitcherId?: number;
  awayPitcherId?: number;
  gameId?: number;
}): Promise<ApiResult<GamePredictionResult>> => {
  try {
    const { homeTeamId, homeTeamName, awayTeamId, awayTeamName, homePitcherId, awayPitcherId, gameId } = params;

    const [gameLineup, liveScoresResult, homeLast10, awayLast10] = await Promise.all([
      gameId ? getGameLineup(gameId) : { home: [], away: [] },
      getLiveScores(),
      getTeamLastTenRecord(homeTeamId),
      getTeamLastTenRecord(awayTeamId),
    ]);

    const [homeData, awayData] = await Promise.all([
      buildTeamData(homeTeamId, homeTeamName, homePitcherId, awayPitcherId, gameLineup.home),
      buildTeamData(awayTeamId, awayTeamName, awayPitcherId, homePitcherId, gameLineup.away),
    ]);

    const parkFactor = PARK_FACTORS[homeTeamId] ?? 1.0;

    // Pitcher quality factors (ERA + WHIP + K/9, blended with recent)
    // In hitter-friendly parks pitcher factors are compressed (more run variance)
    const parkCompression = 1 / Math.sqrt(parkFactor);
    const rawHomeStarterPF = homeData.pitcherStats
      ? computePitcherFactor(homeData.pitcherStats, homeData.pitcherRecentEra)
      : 1.0;
    const rawAwayStarterPF = awayData.pitcherStats
      ? computePitcherFactor(awayData.pitcherStats, awayData.pitcherRecentEra)
      : 1.0;

    // Bullpen factor: invert staff ERA relative to league average (lower ERA → higher factor)
    const staffFactor = (stats: TeamStaffStats | null) => {
      const era = parseFloat(stats?.era ?? '');
      return era > 0 ? clamp(LEAGUE_AVG_ERA / era, 0.80, 1.25) : 1.0;
    };
    const homeBullpenPF = staffFactor(homeData.staffStats);
    const awayBullpenPF = staffFactor(awayData.staffStats);

    // Blend: 65% starter, 35% bullpen
    const rawHomePF = rawHomeStarterPF * 0.65 + homeBullpenPF * 0.35;
    const rawAwayPF = rawAwayStarterPF * 0.65 + awayBullpenPF * 0.35;

    // Compress pitcher factor deviation toward 1.0 based on park
    const homePitcherFactor = 1 + (rawHomePF - 1) * parkCompression;
    const awayPitcherFactor = 1 + (rawAwayPF - 1) * parkCompression;

    // Expected run ratio → base win probability (75% of final)
    // Pitcher factors are higher for better pitchers, so they divide the opposing offense.
    const homeRunExp      = homeData.offensiveScore * parkFactor / awayPitcherFactor;
    const awayRunExp      = awayData.offensiveScore * parkFactor / homePitcherFactor;
    const runTotal        = homeRunExp + awayRunExp;
    const runModelProb    = runTotal > 0 ? homeRunExp / runTotal : 0.5;
    const runModelProbHFA = clamp(runModelProb * 0.95 + 0.05, 0.01, 0.99); // +5% HFA

    // Pythagorean win expectation (20% of final)
    // RS^1.83 / (RS^1.83 + RA^1.83) per team, then normalised head-to-head
    const homeRS = homeData.staffStats?.rsPerGame ?? 0;
    const homeRA = homeData.staffStats?.raPerGame ?? 0;
    const awayRS = awayData.staffStats?.rsPerGame ?? 0;
    const awayRA = awayData.staffStats?.raPerGame ?? 0;
    const EXP = 1.83;
    const homePyth = homeRS > 0 && homeRA > 0
      ? Math.pow(homeRS, EXP) / (Math.pow(homeRS, EXP) + Math.pow(homeRA, EXP))
      : 0.5;
    const awayPyth = awayRS > 0 && awayRA > 0
      ? Math.pow(awayRS, EXP) / (Math.pow(awayRS, EXP) + Math.pow(awayRA, EXP))
      : 0.5;
    const pythProbHome = clamp(homePyth / (homePyth + awayPyth), 0.25, 0.75);
    const hasPythData  = homeRS > 0 && homeRA > 0 && awayRS > 0 && awayRA > 0;

    // Team momentum — last 10 games (5% of final when available)
    const momentumFactor = (record: { wins: number; losses: number } | null): number => {
      if (!record) return 1.0;
      const total10 = record.wins + record.losses;
      if (total10 === 0) return 1.0;
      const winRate = record.wins / total10;
      return clamp(0.94 + winRate * 0.12, 0.97, 1.03);
    };
    const homeMomentum = momentumFactor(homeLast10);
    const awayMomentum = momentumFactor(awayLast10);
    // Convert to a head-to-head probability adjustment
    const momentumProbHome = homeMomentum / (homeMomentum + awayMomentum);
    const hasMomentumData  = homeLast10 !== null && awayLast10 !== null;

    // Run model 75%, Pythagorean 20%, momentum 5% (fall back to run model if data missing)
    const pythWeight     = hasPythData     ? 0.20 : 0;
    const momentumWeight = hasMomentumData ? 0.05 : 0;
    const runWeight      = 1 - pythWeight - momentumWeight;
    const preGameProb    = clamp(
      runWeight * runModelProbHFA +
      pythWeight * pythProbHome +
      momentumWeight * momentumProbHome,
      0.01, 0.99
    );

    let finalProb       = preGameProb;
    let isLive          = false;
    let liveGameState: LiveGameState | undefined;

    if (liveScoresResult.success) {
      const liveGame = liveScoresResult.data.find(
        (g) =>
          isGameInProgress(g) &&
          (gameId == null || g.gamePk === gameId) &&
          ((g.homeTeam.id === homeTeamId && g.awayTeam.id === awayTeamId) ||
           (g.homeTeam.id === awayTeamId && g.awayTeam.id === homeTeamId))
      );

      if (liveGame && liveGame.currentInning) {
        isLive = true;
        const inning     = liveGame.currentInning;
        const isTopHalf  = liveGame.inningHalf === 'top';

        // Normalise scores so homeTeamId is always the "home" side
        const liveHomeScore = liveGame.homeTeam.id === homeTeamId
          ? liveGame.homeScore : liveGame.awayScore;
        const liveAwayScore = liveGame.homeTeam.id === homeTeamId
          ? liveGame.awayScore : liveGame.homeScore;

        const liveProb = liveWinExpectancy(liveHomeScore, liveAwayScore, inning, isTopHalf);

        // Weight live data more heavily as game progresses (30% → 85%)
        const liveWeight   = clamp(0.30 + (inning - 1) * 0.07, 0.30, 0.85);
        finalProb          = clamp(liveWeight * liveProb + (1 - liveWeight) * preGameProb, 0.01, 0.99);

        liveGameState = {
          homeScore:          liveHomeScore,
          awayScore:          liveAwayScore,
          inning,
          inningHalf:         liveGame.inningHalf ?? 'top',
          preGameProbability: preGameProb,
        };
      }
    }

    const predictedWinner: 'home' | 'away' = finalProb >= 0.5 ? 'home' : 'away';

    const starterEdge: GamePredictionResult['starterEdge'] =
      !homeData.pitcherStats || !awayData.pitcherStats || rawHomeStarterPF === rawAwayStarterPF
        ? null
        : rawHomeStarterPF > rawAwayStarterPF ? 'home' : 'away';

    const missingData = homeData.missingData || awayData.missingData;
    // A forecast counts toward the record only if the result isn't known yet and its data is intact.
    const scheduled = liveScoresResult.success
      ? liveScoresResult.data.find((g) => g.gamePk === gameId)
      : undefined;
    const canRecord = !!scheduled && !isGameFinal(scheduled) && !isCalledOff(scheduled.status) && !missingData;
    const confidence = Math.abs(finalProb - 0.5) * 2;

    const keyFactors: string[] = [];

    // Live game state (highest priority when active)
    if (isLive && liveGameState) {
      const { homeScore, awayScore, inning, inningHalf } = liveGameState;
      const leadTeam = homeScore > awayScore ? homeTeamName
        : awayScore > homeScore ? awayTeamName
        : null;
      const scoreLine = `${awayTeamName} ${awayScore} – ${homeScore} ${homeTeamName}`;
      if (leadTeam) {
        keyFactors.push(
          `LIVE (${inningHalf === 'top' ? 'Top' : 'Bot'} ${inning}): ${scoreLine} — ${leadTeam} leading`
        );
      } else {
        keyFactors.push(`LIVE (${inningHalf === 'top' ? 'Top' : 'Bot'} ${inning}): ${scoreLine} — Tied`);
      }
    }

    if (parkFactor >= 1.04) {
      keyFactors.push(
        `Hitter-friendly park (factor ${parkFactor.toFixed(2)}) — expect elevated run scoring`
      );
    } else if (parkFactor <= 0.97) {
      keyFactors.push(
        `Pitcher-friendly park (factor ${parkFactor.toFixed(2)}) — pitching edges amplified`
      );
    }

    // Pitcher quality edge (ERA + WHIP + K/9 composite)
    if (homeData.pitcherStats && awayData.pitcherStats) {
      const homeEra = parseFloat(homeData.pitcherStats.era);
      const awayEra = parseFloat(awayData.pitcherStats.era);
      if (rawHomeStarterPF > rawAwayStarterPF + 0.08) {
        keyFactors.push(
          `${homeTeamName}'s starter has the pitching edge (ERA ${homeData.pitcherStats.era}, WHIP ${homeData.pitcherStats.whip}, ${homeData.pitcherStats.strikeouts} K)`
        );
      } else if (rawAwayStarterPF > rawHomeStarterPF + 0.08) {
        keyFactors.push(
          `${awayTeamName}'s starter has the pitching edge (ERA ${awayData.pitcherStats.era}, WHIP ${awayData.pitcherStats.whip}, ${awayData.pitcherStats.strikeouts} K)`
        );
      } else if (homeEra < awayEra - 0.5) {
        keyFactors.push(
          `${homeTeamName}'s starter has an ERA edge (${homeData.pitcherStats.era} vs ${awayData.pitcherStats.era})`
        );
      } else if (awayEra < homeEra - 0.5) {
        keyFactors.push(
          `${awayTeamName}'s starter has an ERA edge (${awayData.pitcherStats.era} vs ${homeData.pitcherStats.era})`
        );
      }
    }

    // Team pitching staff comparison (starters + relievers)
    if (homeData.staffStats && awayData.staffStats) {
      const homeStaffEra = parseFloat(homeData.staffStats.era);
      const awayStaffEra = parseFloat(awayData.staffStats.era);
      if (homeStaffEra < awayStaffEra - 0.4) {
        keyFactors.push(
          `${homeTeamName}'s pitching staff has an edge (ERA ${homeData.staffStats.era} vs ${awayData.staffStats.era})`
        );
      } else if (awayStaffEra < homeStaffEra - 0.4) {
        keyFactors.push(
          `${awayTeamName}'s pitching staff has an edge (ERA ${awayData.staffStats.era} vs ${homeData.staffStats.era})`
        );
      }
    }

    // Recent pitcher form (if notably better/worse than season ERA)
    for (const { teamName, pitcherStats, pitcherRecentEra } of [homeData, awayData]) {
      if (!pitcherStats || !pitcherRecentEra) continue;
      const change = parseFloat(pitcherRecentEra) - parseFloat(pitcherStats.era);
      if (change < -0.75) {
        keyFactors.push(`${teamName}'s starter is in recent good form (last 3 wks ERA: ${pitcherRecentEra})`);
      } else if (change > 0.75) {
        keyFactors.push(`${teamName}'s starter has struggled recently (last 3 wks ERA: ${pitcherRecentEra})`);
      }
    }

    for (const { teamName, batters } of [homeData, awayData]) {
      const hot = batters.filter((b) => formTag(b) === 'hot').length;
      const cold = batters.filter((b) => formTag(b) === 'cold').length;
      if (hot >= 3) keyFactors.push(`${teamName} lineup is running hot — ${hot} batters above their season pace (last 15 days)`);
      if (cold >= 3) keyFactors.push(`${teamName} lineup is in a slump — ${cold} batters below their season pace (last 15 days)`);
    }

    const homeAdvCount = homeData.batters.filter((b) => b.platoonAdvantage === 'advantage').length;
    const awayAdvCount = awayData.batters.filter((b) => b.platoonAdvantage === 'advantage').length;
    if (homeAdvCount > awayAdvCount + 1) {
      keyFactors.push(`${homeTeamName} has ${homeAdvCount} platoon matchup advantages vs the opposing starter`);
    } else if (awayAdvCount > homeAdvCount + 1) {
      keyFactors.push(`${awayTeamName} has ${awayAdvCount} platoon matchup advantages vs the opposing starter`);
    }

    const homeH2H = homeData.batters.filter((b) => b.h2hAtBats >= 5).length;
    const awayH2H = awayData.batters.filter((b) => b.h2hAtBats >= 5).length;
    if (homeH2H + awayH2H > 0) {
      keyFactors.push(`${homeH2H + awayH2H} batters have significant head-to-head history vs today's starter`);
    }

    if (homeData.offensiveScore > awayData.offensiveScore + 0.05) {
      keyFactors.push(`${homeTeamName}'s lineup projects stronger against this pitching`);
    } else if (awayData.offensiveScore > homeData.offensiveScore + 0.05) {
      keyFactors.push(`${awayTeamName}'s lineup projects stronger against this pitching`);
    }

    // Pythagorean team quality (RS/RA-based season strength)
    if (hasPythData) {
      const homePythPct = Math.round(homePyth * 100);
      const awayPythPct = Math.round(awayPyth * 100);
      if (Math.abs(homePyth - awayPyth) >= 0.06) {
        const strongerTeam = homePyth > awayPyth ? homeTeamName : awayTeamName;
        const strongerPct  = homePyth > awayPyth ? homePythPct : awayPythPct;
        keyFactors.push(
          `${strongerTeam} has the stronger season résumé by run differential (Pythagorean W%: ${strongerPct}%)`
        );
      }
      if (homeRS > 0 && awayRS > 0 && Math.abs(homeRS - awayRS) >= 0.5) {
        const higherOffense = homeRS > awayRS ? homeTeamName : awayTeamName;
        const higherRS = homeRS > awayRS ? homeRS : awayRS;
        keyFactors.push(`${higherOffense} ranks higher in runs scored per game (${higherRS.toFixed(2)} R/G)`);
      }
    }

    if (hasMomentumData && homeLast10 && awayLast10) {
      const homeL10Wins = homeLast10.wins;
      const awayL10Wins = awayLast10.wins;
      if (homeL10Wins >= 7 && homeL10Wins > awayL10Wins + 1) {
        keyFactors.push(`${homeTeamName} is on a hot streak — ${homeL10Wins}-${homeLast10.losses} in their last 10 games`);
      } else if (awayL10Wins >= 7 && awayL10Wins > homeL10Wins + 1) {
        keyFactors.push(`${awayTeamName} is on a hot streak — ${awayL10Wins}-${awayLast10.losses} in their last 10 games`);
      } else if (homeLast10.losses >= 7 && homeLast10.losses > awayLast10.losses + 1) {
        keyFactors.push(`${homeTeamName} is struggling — ${homeL10Wins}-${homeLast10.losses} in their last 10 games`);
      } else if (awayLast10.losses >= 7 && awayLast10.losses > homeLast10.losses + 1) {
        keyFactors.push(`${awayTeamName} is struggling — ${awayL10Wins}-${awayLast10.losses} in their last 10 games`);
      }
    }

    // FIP vs ERA note (surface when FIP meaningfully diverges from ERA — signals luck)
    for (const { teamName, pitcherStats } of [homeData, awayData]) {
      if (!pitcherStats?.fip) continue;
      const { era, fip } = pitcherStats;
      if (parseFloat(era) < parseFloat(fip) - 0.60) {
        keyFactors.push(`${teamName}'s starter's ERA (${era}) may be unsustainably low — FIP is ${fip}`);
      } else if (parseFloat(fip) < parseFloat(era) - 0.60) {
        keyFactors.push(`${teamName}'s starter pitching better than ERA suggests — FIP is ${fip} vs ERA ${era}`);
      }
    }

    if (keyFactors.length === 0) {
      keyFactors.push('Both teams are evenly matched in this matchup');
    }

    return {
      success: true,
      data: {
        homeTeam: homeData,
        awayTeam: awayData,
        predictedWinner,
        homeWinProbability: finalProb,
        confidence,
        keyFactors,
        isLive,
        liveGameState,
        parkFactor,
        starterEdge,
        canRecord,
        missingData,
      },
    };
  } catch (error) {
    return { success: false, error: formatError(error) };
  }
};

export interface GameResult {
  homeScore: number;
  awayScore: number;
  isFinal: boolean;
}

export const getGameResult = async (gameId: number): Promise<GameResult | null> => {
  try {
    const response = await api.get('/schedule', {
      params: { gamePks: gameId, hydrate: 'linescore' },
    });
    // A makeup game keeps its gamePk, so the postponed date is listed alongside the one that was played.
    const games = (response.data?.dates ?? []).flatMap((d: { games?: unknown[] }) => d.games ?? []);
    const game = games.find((g: { status?: object }) => isStatusFinal(g.status)) ?? games[games.length - 1];
    if (!game) return null;
    const isFinal = isStatusFinal(game.status);
    return {
      homeScore: game.teams?.home?.score ?? game.linescore?.teams?.home?.runs ?? 0,
      awayScore: game.teams?.away?.score ?? game.linescore?.teams?.away?.runs ?? 0,
      isFinal,
    };
  } catch {
    return null;
  }
};
