import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('axios', () => {
  const get = jest.fn();
  return { create: () => ({ get }), AxiosError: class extends Error {}, __get: get };
});
jest.mock('axios-retry', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItem: jest.fn(async (k: string) => store.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    removeItem: jest.fn(async (k: string) => void store.delete(k)),
  };
});

import {
  getGameResult,
  getPitcherSeasonStats,
  getTeamBullpenFatigue,
  getTodaysGameForTeam,
  mlbToday,
  predictGame,
} from '../../services/mlbApi';
import { getPredictionRecords, savePredictionRecord } from '../../services/storage';
import { toPredictionRecord } from '../../utils/predictionRecord';
import { __clearApiCacheForTests } from '../../services/apiCache';
import type { PredictionRecord } from '../../types';

const mockGet = (axios as unknown as { __get: jest.Mock }).__get;
const store = (AsyncStorage as unknown as { __store: Map<string, string> }).__store;

const STATUS = {
  preview: { abstractGameState: 'Preview', codedGameState: 'P', detailedState: 'Scheduled' },
  live: { abstractGameState: 'Live', codedGameState: 'I', detailedState: 'In Progress' },
  final: { abstractGameState: 'Final', codedGameState: 'F', detailedState: 'Final' },
  // As returned by MLB for a postponed game.
  postponed: { abstractGameState: 'Final', codedGameState: 'D', detailedState: 'Postponed' },
};
const game = (gamePk: number, status: object, home?: number, away?: number, linescore?: object) => ({
  gamePk,
  gameDate: '2026-06-01T23:10:00Z',
  status,
  linescore,
  teams: { home: { team: { id: 1, name: 'Home' }, score: home }, away: { team: { id: 2, name: 'Away' }, score: away } },
});
const schedule = (...games: object[]) => ({ data: { dates: [{ games }] } });

beforeEach(() => {
  mockGet.mockReset();
  store.clear();
  __clearApiCacheForTests();
});

describe('game status', () => {
  it('does not treat a postponed game as final', async () => {
    mockGet.mockResolvedValue(schedule(game(10, STATUS.postponed)));
    expect((await getGameResult(10))?.isFinal).toBe(false);
    const today = await getTodaysGameForTeam(1);
    expect(today.success && today.data.status).toBe('Postponed');
  });

  it('settles a postponed game from its makeup date', async () => {
    mockGet.mockResolvedValue({
      data: { dates: [{ games: [game(10, STATUS.postponed)] }, { games: [game(10, STATUS.final, 5, 4)] }] },
    });
    expect(await getGameResult(10)).toEqual({ homeScore: 5, awayScore: 4, isFinal: true });
  });

  it.each([
    ['the second game once the first is over', [STATUS.final, STATUS.preview], 11],
    ['the game being played', [STATUS.live, STATUS.preview], 10],
    ['the last game when both are over', [STATUS.final, STATUS.final], 11],
  ])('shows %s of a doubleheader', async (_, [first, second], expected) => {
    mockGet.mockResolvedValue(schedule(game(10, first, 1, 0), game(11, second, 2, 0)));
    const today = await getTodaysGameForTeam(1);
    expect(today.success && today.data.gameId).toBe(expected);
  });

  it('keeps late West Coast games on the same schedule date', () => {
    expect(mlbToday(new Date('2026-07-02T06:30:00Z'))).toBe('2026-07-01'); // 2:30 AM Eastern
    expect(mlbToday(new Date('2026-07-02T16:00:00Z'))).toBe('2026-07-02');
  });
});

describe('which predictions count', () => {
  const line = { gamesPlayed: 50, atBats: 200, hits: 60, homeRuns: 8, baseOnBalls: 20 };
  const serve = (games: object[], failStats = false) => async (url: string) => {
    if (url.startsWith('/schedule')) return schedule(...games);
    if (/\/roster/.test(url)) {
      return {
        data: {
          roster: [{ person: { id: 101, fullName: 'B' }, position: { type: 'Outfielder', abbreviation: 'LF', code: '7', name: 'LF' } }],
        },
      };
    }
    if (failStats && url.startsWith('/people')) throw new Error('down');
    if (url.startsWith('/people?personIds=')) return { data: { people: [{ id: 101, fullName: 'B', stats: [{ splits: [{ stat: line }] }] }] } };
    return { data: {} };
  };
  const predict = async (games: object[], failStats = false) => {
    mockGet.mockImplementation(serve(games, failStats));
    const r = await predictGame({ homeTeamId: 1, homeTeamName: 'Home', awayTeamId: 2, awayTeamName: 'Away', gameId: 10 });
    if (!r.success) throw new Error(r.error);
    return r.data;
  };

  it('records only games whose result is not known yet', async () => {
    expect((await predict([game(10, STATUS.preview)])).canRecord).toBe(true);
    for (const status of [STATUS.final, STATUS.postponed]) {
      __clearApiCacheForTests();
      expect((await predict([game(10, status, 3, 1)])).canRecord).toBe(false);
    }
  });

  it('records the pre-game forecast for a game in progress', async () => {
    const inning = { currentInning: 8, isTopInning: true, teams: { home: { runs: 0 }, away: { runs: 9 } } };
    const p = await predict([game(10, STATUS.live, 0, 9, inning)]);
    const saved = toPredictionRecord(10, p);
    expect(p.homeWinProbability).toBeLessThan(0.2);
    expect(saved.homeWinProbability).toBe(p.liveGameState!.preGameProbability);
    expect(saved.predictedWinner).toBe('home');
  });

  it('does not record a prediction built on missing stats', async () => {
    const p = await predict([game(10, STATUS.preview)], true);
    expect(p.missingData).toBe(true);
    expect(p.canRecord).toBe(false);
  });

  it('ignores the live score of the other game of a doubleheader', async () => {
    const inning = { currentInning: 5, isTopInning: true, teams: { home: { runs: 9 }, away: { runs: 0 } } };
    const p = await predict([game(9, STATUS.live, 9, 0, inning), game(10, STATUS.preview)]);
    expect(p.isLive).toBe(false);
  });

  it('gives a home team down one in the bottom of the 9th a real chance', async () => {
    const inning = { currentInning: 9, isTopInning: false, teams: { home: { runs: 3 }, away: { runs: 4 } } };
    const p = await predict([game(10, STATUS.live, 3, 4, inning)]);
    expect(p.homeWinProbability).toBeGreaterThan(0.12);
    expect(p.homeWinProbability).toBeLessThan(0.3);
  });
});

describe('pitching data', () => {
  it('shows a dash, not 0.00, for a pitcher without stats', async () => {
    mockGet.mockImplementation(async (url: string) =>
      url.includes('/stats') ? { data: { stats: [] } } : { data: { people: [{ id: 5, fullName: 'Debut' }] } });
    const r = await getPitcherSeasonStats(5);
    expect(r.success && r.data.stats.era).toBe('—');
  });

  it('leaves starters out of the bullpen and reports pitchers it could not check', async () => {
    const pitcher = (id: number) => ({ person: { id, fullName: `P ${id}` }, position: { type: 'Pitcher', abbreviation: 'P' } });
    mockGet.mockImplementation(async (url: string) => {
      if (/\/roster/.test(url)) return { data: { roster: [1, 2, 3].map(pitcher) } };
      if (url.startsWith('/people/3/')) throw new Error('down');
      const gamesStarted = url.startsWith('/people/1/') ? 1 : 0;
      return { data: { stats: [{ splits: [{ date: mlbToday(), stat: { gamesStarted, numberOfPitches: 20 } }] }] } };
    });
    const r = await getTeamBullpenFatigue(1, 'Home');
    if (!r.success) throw new Error(r.error);
    expect(r.data.pitchers.map((p) => p.playerId)).toEqual([2]);
    expect(r.data.uncheckedCount).toBe(1);
  });
});

describe('prediction history storage', () => {
  const record = (gameId: number) => ({ gameId, isCorrect: null }) as PredictionRecord;

  it('never overwrites a history it failed to read', async () => {
    await savePredictionRecord(record(1));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('storage busy'));
    await savePredictionRecord(record(2));
    expect((await getPredictionRecords()).map((r) => r.gameId)).toEqual([1]);
  });

  it('sets unreadable contents aside before starting fresh', async () => {
    await savePredictionRecord(record(1));
    const [key] = [...store.keys()];
    store.set(key, '{broken');
    await savePredictionRecord(record(2));
    expect((await getPredictionRecords()).map((r) => r.gameId)).toEqual([2]);
    expect(store.get(`${key}:unreadable`)).toBe('{broken');
  });
});
