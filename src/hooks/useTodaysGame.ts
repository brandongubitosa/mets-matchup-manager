import { useState, useEffect, useCallback, useRef } from 'react';
import { TodaysGame, Player } from '../types';
import {
  getTodaysGameForTeam,
  getOpposingPitcherForTeam,
  getPlayerDetails,
  invalidateTodaysGameCache,
  invalidateGameLineupCache,
  invalidateTeamRosterCache,
} from '../services/mlbApi';

interface UseTodaysGameReturn {
  game: TodaysGame | null;
  opposingPitcher: Player | null;
  loading: boolean;
  error: string | null;
  refetch: (forceRefresh?: boolean) => Promise<void>;
}

export const useTodaysGame = (teamId: number): UseTodaysGameReturn => {
  const [game, setGame] = useState<TodaysGame | null>(null);
  const [opposingPitcher, setOpposingPitcher] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Only the newest request may update state: switching teams can leave an older one in flight.
  const latestRequest = useRef(0);

  const fetchGame = useCallback(async (forceRefresh = false) => {
    const request = ++latestRequest.current;
    setLoading(true);
    setError(null);
    if (forceRefresh) {
      invalidateTodaysGameCache(teamId);
      invalidateTeamRosterCache(teamId);
    }

    const gameResult = await getTodaysGameForTeam(teamId);
    if (request !== latestRequest.current) return;

    if (!gameResult.success) {
      setGame(null);
      setOpposingPitcher(null);
      setError(gameResult.error);
      setLoading(false);
      return;
    }

    setGame(gameResult.data);
    if (forceRefresh) {
      if (gameResult.data.gameId) {
        invalidateGameLineupCache(gameResult.data.gameId);
      }
      invalidateTeamRosterCache(gameResult.data.opponent.id);
    }

    // Show the scheduled probable pitcher right away, then load his details: the schedule leaves out his
    // throwing hand. With no probable announced, the boxscore names the starter.
    const probable = gameResult.data.probablePitcher;
    if (probable) {
      const [firstName, ...rest] = probable.fullName.split(' ');
      setOpposingPitcher({
        ...probable,
        firstName,
        lastName: rest.join(' '),
        position: { code: '1', name: 'Pitcher', type: 'Pitcher', abbreviation: 'P' },
      });
    }
    const myPitcher = gameResult.data.myProbablePitcher;
    const [pitcherResult, myPitcherResult] = await Promise.all([
      probable ? getPlayerDetails(probable.id) : getOpposingPitcherForTeam(gameResult.data.gameId, teamId),
      myPitcher ? getPlayerDetails(myPitcher.id) : null,
    ]);
    if (request !== latestRequest.current) return;
    if (myPitcher && myPitcherResult?.success) {
      const pitchHand = myPitcherResult.data.pitchHand?.code;
      setGame({ ...gameResult.data, myProbablePitcher: { ...myPitcher, pitchHand } });
    }
    if (pitcherResult.success) {
      setOpposingPitcher(pitcherResult.data);
    } else if (!probable) {
      setOpposingPitcher(null);
    }

    setLoading(false);
  }, [teamId]);

  useEffect(() => {
    fetchGame(false);
  }, [fetchGame]);

  return {
    game,
    opposingPitcher,
    loading,
    error,
    refetch: (forceRefresh = true) => fetchGame(forceRefresh),
  };
};
