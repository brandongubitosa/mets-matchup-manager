import axios, { AxiosError } from 'axios';

jest.mock('axios', () => {
  const mockGet = jest.fn();

  class MockAxiosError extends Error {
    isAxiosError = true;
    code?: string;
    response?: { status: number };

    constructor(message: string) {
      super(message);
      this.name = 'AxiosError';
    }
  }

  return {
    create: jest.fn(() => ({
      get: mockGet,
    })),
    AxiosError: MockAxiosError,
    __mockGet: mockGet,
  };
});

jest.mock('axios-retry', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const mockGet = (axios as any).__mockGet;
const MockAxiosError = (axios as any).AxiosError;

import {
  getTeamRoster,
  getTeamBatters,
  getTeamPitchers,
  getBatterVsPitcher,
  getTodaysGameForTeam,
  getPlayerDetails,
  getUmpireStats,
  predictGame,
} from '../../services/mlbApi';
import { __clearApiCacheForTests } from '../../services/apiCache';

describe('mlbApi', () => {
  beforeEach(() => {
    mockGet.mockReset();
    __clearApiCacheForTests();
  });

  describe('getTeamRoster', () => {
    it('returns roster on success', async () => {
      const mockRoster = {
        roster: [
          {
            person: { id: 1, fullName: 'Test Player', firstName: 'Test', lastName: 'Player' },
            jerseyNumber: '7',
            position: { type: 'Outfielder', abbreviation: 'RF' },
            status: { code: 'A' },
          },
        ],
      };

      mockGet.mockResolvedValueOnce({ data: mockRoster });

      const result = await getTeamRoster(121);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toHaveLength(1);
        expect(result.data[0].fullName).toBe('Test Player');
      }
    });

    it('returns error on network failure', async () => {
      const axiosError = new MockAxiosError('timeout');
      axiosError.code = 'ECONNABORTED';
      mockGet.mockRejectedValueOnce(axiosError);

      const result = await getTeamRoster(121);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('timed out');
      }
    });

    it('handles 404 response', async () => {
      const axiosError = new MockAxiosError('Not found');
      axiosError.response = { status: 404 };
      mockGet.mockRejectedValueOnce(axiosError);

      const result = await getTeamRoster(121);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('not found');
      }
    });

    it('handles empty roster', async () => {
      mockGet.mockResolvedValueOnce({ data: { roster: [] } });

      const result = await getTeamRoster(121);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toHaveLength(0);
      }
    });

    it('handles null roster', async () => {
      mockGet.mockResolvedValueOnce({ data: {} });

      const result = await getTeamRoster(121);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toHaveLength(0);
      }
    });
  });

  describe('getTeamBatters and getTeamPitchers', () => {
    it('splits the roster by position', async () => {
      const player = (id: number, type: string) => ({
        person: { id, fullName: `${type} ${id}` },
        position: { type, abbreviation: type[0] },
        status: { code: 'A' },
      });
      mockGet.mockResolvedValue({ data: { roster: [player(1, 'Outfielder'), player(2, 'Pitcher')] } });
      const lists = await Promise.all([getTeamBatters(121), getTeamPitchers(121)]);
      expect(lists.map((l) => l.success && l.data.map((p) => p.id))).toEqual([[1], [2]]);
    });

    it('lists two-way players as both batters and pitchers', async () => {
      const twoWay = {
        person: { id: 3, fullName: 'Two Way' },
        position: { type: 'Two-Way Player', abbreviation: 'TWP' },
        status: { code: 'A' },
      };
      mockGet.mockResolvedValue({ data: { roster: [twoWay] } });
      const lists = await Promise.all([getTeamBatters(121), getTeamPitchers(121)]);
      expect(lists.map((l) => l.success && l.data.length)).toEqual([1, 1]);
    });

    it('reports a failed request instead of an empty roster', async () => {
      mockGet.mockRejectedValueOnce(new Error('Network error'));

      const batters = await getTeamBatters(121);

      expect(batters.success).toBe(false);
    });
  });

  describe('getBatterVsPitcher', () => {
    it('returns matchup stats', async () => {
      mockGet
        .mockResolvedValueOnce({
          data: {
            stats: [{
              splits: [{
                stat: {
                  gamesPlayed: 10,
                  plateAppearances: 28,
                  atBats: 25,
                  hits: 8,
                  doubles: 2,
                  triples: 0,
                  homeRuns: 1,
                  rbi: 5,
                  baseOnBalls: 3,
                  strikeOuts: 6,
                },
              }],
            }],
          },
        })
        .mockResolvedValueOnce({
          data: {
            people: [{
              id: 123,
              fullName: 'Test Batter',
              firstName: 'Test',
              lastName: 'Batter',
              primaryPosition: { type: 'Outfielder' },
              batSide: { code: 'R', description: 'Right' },
            }],
          },
        })
        .mockResolvedValueOnce({
          data: {
            people: [{
              id: 456,
              fullName: 'Test Pitcher',
              firstName: 'Test',
              lastName: 'Pitcher',
              primaryPosition: { type: 'Pitcher' },
              pitchHand: { code: 'L', description: 'Left' },
            }],
          },
        })
        .mockResolvedValueOnce({
          data: {
            stats: [{ splits: [{ stat: { gamesPlayed: 100, atBats: 400, hits: 110 } }] }],
          },
        });

      const result = await getBatterVsPitcher(123, 456);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.batter.fullName).toBe('Test Batter');
        expect(result.data.pitcher.fullName).toBe('Test Pitcher');
        expect(result.data.stats.atBats).toBe(25);
        expect(result.data.stats.plateAppearances).toBe(28);
        expect(result.data.stats.hits).toBe(8);
      }
    });

    it('returns empty stats when no matchup history', async () => {
      mockGet
        .mockResolvedValueOnce({ data: { stats: [] } })
        .mockResolvedValueOnce({
          data: { people: [{ id: 123, fullName: 'Batter', primaryPosition: {} }] },
        })
        .mockResolvedValueOnce({
          data: { people: [{ id: 456, fullName: 'Pitcher', primaryPosition: {} }] },
        })
        .mockResolvedValueOnce({
          data: { stats: [{ splits: [{ stat: { gamesPlayed: 50, atBats: 200, hits: 50 } }] }] },
        });

      const result = await getBatterVsPitcher(123, 456);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.stats.atBats).toBe(0);
        expect(result.data.stats.avg).toBe('.000');
      }
    });

    it('handles player not found', async () => {
      mockGet
        .mockResolvedValueOnce({ data: { stats: [] } })
        .mockResolvedValueOnce({ data: { people: [] } })
        .mockResolvedValueOnce({ data: { people: [] } })
        .mockResolvedValueOnce({ data: { stats: [] } });

      const result = await getBatterVsPitcher(123, 456);

      expect(result.success).toBe(false);
    });

    it('calculates stats correctly', async () => {
      mockGet
        .mockResolvedValueOnce({
          data: {
            stats: [{
              splits: [{
                stat: {
                  atBats: 10,
                  plateAppearances: 12,
                  hits: 3,
                  doubles: 1,
                  triples: 0,
                  homeRuns: 1,
                  rbi: 2,
                  baseOnBalls: 2,
                  strikeOuts: 3,
                  hitByPitch: 0,
                  sacFlies: 0,
                },
              }],
            }],
          },
        })
        .mockResolvedValueOnce({
          data: { people: [{ id: 1, fullName: 'B', primaryPosition: {} }] },
        })
        .mockResolvedValueOnce({
          data: { people: [{ id: 2, fullName: 'P', primaryPosition: {} }] },
        })
        .mockResolvedValueOnce({
          data: { stats: [{ splits: [{ stat: { gamesPlayed: 80, atBats: 300, hits: 90 } }] }] },
        });

      const result = await getBatterVsPitcher(1, 2);

      expect(result.success).toBe(true);
      if (result.success) {
        // AVG = 3/10 = .300
        expect(result.data.stats.avg).toBe('.300');
        // OBP = (3+2+0)/(10+2+0+0) = 5/12 = .417
        expect(result.data.stats.obp).toBe('.417');
        expect(result.data.stats.plateAppearances).toBe(12);
      }
    });
  });

  describe('getTodaysGameForTeam', () => {
    it('returns game info when scheduled', async () => {
      mockGet.mockResolvedValueOnce({
        data: {
          dates: [{
            games: [{
              gamePk: 12345,
              gameDate: '2024-06-15T19:10:00Z',
              teams: {
                home: { team: { id: 121, name: 'New York Mets' } },
                away: { team: { id: 143, name: 'Philadelphia Phillies' } },
              },
            }],
          }],
        },
      });

      const result = await getTodaysGameForTeam(121);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.gameId).toBe(12345);
        expect(result.data.homeTeam.name).toBe('New York Mets');
      }
    });

    it('returns error when no game scheduled', async () => {
      mockGet.mockResolvedValueOnce({
        data: { dates: [] },
      });

      const result = await getTodaysGameForTeam(121);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('No game');
      }
    });

    it('handles empty games array', async () => {
      mockGet.mockResolvedValueOnce({
        data: { dates: [{ games: [] }] },
      });

      const result = await getTodaysGameForTeam(121);

      expect(result.success).toBe(false);
    });
  });

  describe('getPlayerDetails', () => {
    it('returns player details', async () => {
      mockGet.mockResolvedValueOnce({
        data: {
          people: [{
            id: 123,
            fullName: 'Test Player',
            firstName: 'Test',
            lastName: 'Player',
            primaryNumber: '7',
            primaryPosition: { type: 'Outfielder', abbreviation: 'RF' },
            batSide: { code: 'R' },
            pitchHand: { code: 'R' },
          }],
        },
      });

      const result = await getPlayerDetails(123);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.fullName).toBe('Test Player');
        expect(result.data.primaryNumber).toBe('7');
      }
    });

    it('returns error for unknown player', async () => {
      mockGet.mockResolvedValueOnce({
        data: { people: [] },
      });

      const result = await getPlayerDetails(99999);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('not found');
      }
    });
  });

  describe('getUmpireStats', () => {
    const schedule = {
      data: {
        dates: [{ games: [{ officials: [
          { official: { fullName: 'Pat Hoberg' }, officialType: 'Home Plate' },
        ] }] }],
      },
    };

    it('reads career stats from the /api/umpires function', async () => {
      mockGet
        .mockResolvedValueOnce(schedule)
        .mockResolvedValueOnce({
          data: { rows: [{
            umpire: 'Pat Hoberg', n: 400, overall_accuracy_wmean: 95.1,
            consistency_wmean: 96.0, total_run_impact_mean: 0.9,
          }] },
        });

      const result = await getUmpireStats(1);

      expect(mockGet).toHaveBeenLastCalledWith('/api/umpires');
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe('Pat Hoberg');
        expect(result.data.accuracyRating).toBe('accurate');
      }
    });

    it('reports unavailable stats when the function returns no rows', async () => {
      mockGet
        .mockResolvedValueOnce(schedule)
        .mockResolvedValueOnce({ data: { rows: [] } });

      const result = await getUmpireStats(1);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Umpire stats unavailable');
      }
    });

    it('reports a network error when the function fails', async () => {
      const axiosError = new MockAxiosError('Request failed with status code 502');
      axiosError.response = { status: 502 };
      mockGet.mockResolvedValueOnce(schedule).mockRejectedValueOnce(axiosError);

      const result = await getUmpireStats(1);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toBe('Network error: Request failed with status code 502');
      }
    });
  });

  describe('predictGame requests', () => {
    const ids = { 1: [101, 102, 103], 2: [201, 202, 203] } as Record<number, number[]>;
    const line = { gamesPlayed: 50, atBats: 200, hits: 60, doubles: 10, triples: 1, homeRuns: 8, baseOnBalls: 20 };
    const person = (id: number) => ({ id, fullName: `Player ${id}`, batSide: { code: 'L', description: 'Left' } });

    const serve = (batchWorks: boolean) => async (url: string) => {
      const roster = url.match(/^\/teams\/(\d+)\/roster/);
      if (roster) {
        return {
          data: {
            roster: ids[Number(roster[1])].map((id) => ({
              person: person(id),
              position: { code: '7', name: 'Outfielder', type: 'Outfielder', abbreviation: 'LF' },
            })),
          },
        };
      }
      if (url.startsWith('/people?personIds=')) {
        if (!batchWorks) throw new Error('batch unavailable');
        const wanted = url.match(/personIds=([\d,]+)/)![1].split(',').map(Number);
        return { data: { people: wanted.map((id) => ({ ...person(id), stats: [{ splits: [{ stat: line }] }] })) } };
      }
      const one = url.match(/^\/people\/(\d+)$/);
      if (one) return { data: { people: [person(Number(one[1]))] } };
      if (/^\/people\/\d+\/stats/.test(url)) return { data: { stats: [{ splits: [{ stat: line }] }] } };
      if (url.startsWith('/standings')) return { data: { records: [] } };
      return { data: {} };
    };
    const game = { homeTeamId: 1, homeTeamName: 'Home', awayTeamId: 2, awayTeamName: 'Away' };
    const urls = () => mockGet.mock.calls.map((c: unknown[]) => String(c[0]));

    it('loads each lineup in one request and standings once, with the same result as per-player requests', async () => {
      mockGet.mockImplementation(serve(true));
      const batched = await predictGame(game);
      expect(batched.success).toBe(true);
      expect(urls().filter((u: string) => u.startsWith('/people?personIds='))).toHaveLength(2);
      expect(urls().filter((u: string) => /^\/people\/\d+$/.test(u))).toHaveLength(0);
      expect(urls().filter((u: string) => u.startsWith('/standings'))).toHaveLength(1);

      mockGet.mockReset();
      __clearApiCacheForTests();
      mockGet.mockImplementation(serve(false));
      const fallback = await predictGame(game);
      expect(urls().filter((u: string) => /^\/people\/\d+$/.test(u))).toHaveLength(6);
      expect(fallback).toEqual(batched);
    });
  });

  describe('predictGame recent form', () => {
    const line = (gamesPlayed: number, hits: number) => ({ gamesPlayed, atBats: gamesPlayed * 4, hits });
    const season = line(100, 100); // .250/.250
    const oneTeam = { team: { id: 9 }, stat: { ...line(4, 0), era: '9.00', inningsPitched: '4.0' } };
    const total = { stat: { ...line(10, 20), era: '2.50', inningsPitched: '18.0' } }; // .500/.500

    const run = async (recentSplits: object[]) => {
      mockGet.mockImplementation(async (url: string) => {
        const person = { id: 101, fullName: 'Batter', batSide: { code: 'R', description: 'Right' } };
        if (/^\/teams\/\d+\/roster/.test(url)) {
          return { data: { roster: [{ person, position: { code: '7', name: 'Outfielder', type: 'Outfielder', abbreviation: 'LF' } }] } };
        }
        if (url.startsWith('/people?personIds=')) {
          return { data: { people: [{ ...person, stats: [{ splits: [{ stat: season }] }] }] } };
        }
        if (url.includes('startDate=') && url.includes('/stats?')) {
          // Like the real API: only byDateRange honours the dates.
          const splits = url.includes('stats=byDateRange') ? recentSplits : [{ stat: { ...season, era: '4.00' } }];
          return { data: { stats: [{ splits }] } };
        }
        if (/^\/people\/\d+$/.test(url)) return { data: { people: [person] } };
        return { data: {} };
      });
      const res = await predictGame({
        homeTeamId: 1, homeTeamName: 'Home', awayTeamId: 2, awayTeamName: 'Away', homePitcherId: 501, awayPitcherId: 502,
      });
      if (!res.success) throw new Error('prediction failed');
      return res.data.homeTeam;
    };

    it('uses stats from the date window, combined across teams', async () => {
      const team = await run([oneTeam, total]);
      expect(team.batters[0].recentGames).toBe(10);
      expect(team.batters[0].recentOPS).toBeCloseTo(1.0);
      expect(team.batters[0].seasonOPS).toBeCloseTo(0.5);
      expect(team.pitcherRecentEra).toBe('2.50');
    });

    it('counts a hitless stretch and a scoreless stretch as real form', async () => {
      const team = await run([{ stat: { ...line(5, 0), era: '0.00', inningsPitched: '7.0' } }]);
      expect(team.batters[0].recentOPS).toBe(0);
      expect(team.batters[0].effectiveOPS).toBeCloseTo(0.3); // 0.5 * 0.55, raised to the 0.3 floor
      expect(team.pitcherRecentEra).toBe('0.00');
    });

    it('falls back to season form when there were no games in the window', async () => {
      const team = await run([]);
      expect(team.batters[0].recentOPS).toBeUndefined();
      expect(team.batters[0].effectiveOPS).toBeCloseTo(0.5);
      expect(team.pitcherRecentEra).toBeUndefined();
    });
  });

  describe('predictGame pitching', () => {
    const base = { gamesPlayed: 25, gamesStarted: 25, inningsPitched: '150.0' };
    const ace = { ...base, era: '2.00', whip: '0.90', strikeOuts: 190, homeRuns: 8, baseOnBalls: 25 };
    const weak = { ...base, era: '6.00', whip: '1.60', strikeOuts: 90, homeRuns: 28, baseOnBalls: 60 };
    const recent = (era: string) => ({ ...base, era, inningsPitched: '20.0' });
    type Line = typeof ace;

    // Identical lineups, so only the starters differ.
    const homeWinProb = async (home: Line, away: Line, homeRecent?: object) => {
      __clearApiCacheForTests();
      mockGet.mockImplementation(async (url: string) => {
        const person = { id: 101, fullName: 'Batter' };
        if (/^\/teams\/\d+\/roster/.test(url)) {
          return { data: { roster: [{ person, position: { code: '7', name: 'Outfielder', type: 'Outfielder', abbreviation: 'LF' } }] } };
        }
        const pitcher = url.match(/^\/people\/(501|502)/)?.[1];
        if (pitcher) {
          const isRecent = url.includes('startDate=');
          const stat = isRecent ? (pitcher === '501' ? homeRecent : undefined) : pitcher === '501' ? home : away;
          const stats = [{ splits: stat ? [{ stat }] : [] }];
          return { data: { people: [{ id: Number(pitcher), fullName: 'Pitcher', stats }], stats } };
        }
        return { data: {} };
      });
      const res = await predictGame({
        homeTeamId: 1, homeTeamName: 'Home', awayTeamId: 2, awayTeamName: 'Away', homePitcherId: 501, awayPitcherId: 502,
      });
      if (!res.success) throw new Error('prediction failed');
      expect(res.data.homeTeam.pitcherStats).not.toBeNull();
      return res.data.homeWinProbability;
    };

    it('favors the team with the better starter', async () => {
      const even = await homeWinProb(ace, ace);
      expect(await homeWinProb(ace, weak)).toBeGreaterThan(even);
      expect(await homeWinProb(weak, ace)).toBeLessThan(even);
    });

    it('favors a team whose starter has pitched well recently', async () => {
      const season = await homeWinProb(weak, weak);
      expect(await homeWinProb(weak, weak, recent('1.50'))).toBeGreaterThan(season);
      expect(await homeWinProb(ace, ace, recent('9.00'))).toBeLessThan(await homeWinProb(ace, ace));
    });
  });
});
