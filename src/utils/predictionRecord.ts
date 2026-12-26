import type { GamePredictionResult, PredictionRecord } from '../types';
import { mlbToday } from '../services/mlbApi';

/**
 * The record to save for a prediction. For a game in progress it stores the pre-game forecast, not the
 * odds adjusted for the current score. Callers check `prediction.canRecord` first.
 */
export function toPredictionRecord(gameId: number, prediction: GamePredictionResult): PredictionRecord {
  const { homeTeam, awayTeam, liveGameState, homeWinProbability } = prediction;
  const homeProb = liveGameState?.preGameProbability ?? homeWinProbability;
  return {
    gameId,
    date: mlbToday(),
    homeTeamId: homeTeam.teamId,
    homeTeamName: homeTeam.teamName,
    awayTeamId: awayTeam.teamId,
    awayTeamName: awayTeam.teamName,
    predictedWinner: homeProb >= 0.5 ? 'home' : 'away',
    homeWinProbability: homeProb,
    confidence: Math.abs(homeProb - 0.5) * 2,
    actualWinner: null,
    actualHomeScore: null,
    actualAwayScore: null,
    isCorrect: null,
    savedAt: new Date().toISOString(),
  };
}
