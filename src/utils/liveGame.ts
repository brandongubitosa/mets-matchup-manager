import { MLB_TEAMS } from '../constants';
import type { GamePredictionRouteParams, LiveGame } from '../types';

type GameStatusFields = { abstractGameState?: string; detailedState?: string; codedGameState?: string };

/** Postponed or cancelled. MLB reports these as abstractGameState "Final", so check this before "Final". */
export function isCalledOff(status: GameStatusFields | undefined): boolean {
  return (
    status?.codedGameState === 'D' ||
    status?.codedGameState === 'C' ||
    /^(Postponed|Cancell?ed)/.test(status?.detailedState ?? '')
  );
}

/** Played to a result, not merely off the schedule. */
export function isStatusFinal(status: GameStatusFields | undefined): boolean {
  return (status?.abstractGameState === 'Final' || status?.codedGameState === 'F') && !isCalledOff(status);
}

/**
 * MLB schedule `codedGameState` is more reliable than `abstractGameState` alone
 * (e.g. games can be underway while some fields still read as Preview).
 */
export function isGameInProgress(game: LiveGame): boolean {
  const code = game.codedGameState;
  return game.status.abstractGameState === 'Live' || code === 'I';
}

export function isGameFinal(game: LiveGame): boolean {
  return isStatusFinal(game.status);
}

export function isScoreboardStarted(game: LiveGame): boolean {
  return isGameInProgress(game) || isGameFinal(game);
}

/** Lower number sorts earlier: live, other, preview, final */
export function liveGameSortOrder(game: LiveGame): number {
  if (isGameInProgress(game)) return 0;
  const abs = game.status.abstractGameState;
  if (abs === 'Preview' || abs === 'Pre-Game') return 2;
  if (isGameFinal(game) || isCalledOff(game.status)) return 3;
  return 1;
}

export function buildGamePredictionRouteParams(
  game: LiveGame,
  highlightTeamId?: number
): GamePredictionRouteParams {
  const homeId = game.homeTeam.id;
  const awayId = game.awayTeam.id;
  const focusTeamId =
    highlightTeamId != null && (homeId === highlightTeamId || awayId === highlightTeamId)
      ? highlightTeamId
      : awayId;

  const isUserHome = focusTeamId === homeId;
  const opponentTeamId = isUserHome ? awayId : homeId;

  const teamName =
    MLB_TEAMS[focusTeamId]?.name ?? (isUserHome ? game.homeTeam.name : game.awayTeam.name);
  const opponentTeamName =
    MLB_TEAMS[opponentTeamId]?.name ?? (isUserHome ? game.awayTeam.name : game.homeTeam.name);

  const teamPitcherId = isUserHome    ? game.homeProbablePitcher?.id
    : game.awayProbablePitcher?.id;
  const opponentPitcherId = isUserHome
    ? game.awayProbablePitcher?.id
    : game.homeProbablePitcher?.id;

  return {
    teamId: focusTeamId,
    teamName,
    opponentTeamId,
    opponentTeamName,
    isHome: isUserHome,
    gameId: game.gamePk,
    teamPitcherId,
    opponentPitcherId,
  };
}
