import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';

export type MatchupMode = 'batter' | 'pitcher';

export type MatchupFlowBaseParams = {
  teamId: number;
  teamName: string;
  opponentTeamId?: number;
  opponentTeamName?: string;
};

export type MatchupRouteParams = MatchupFlowBaseParams & {
  /** Select this player once the roster has loaded. */
  pendingPlayerId?: number;
  clearSelection?: boolean;
};

export type GamePredictionRouteParams = {
  teamId: number;
  teamName: string;
  opponentTeamId: number;
  opponentTeamName: string;
  isHome: boolean;
  gameId?: number;
  teamPitcherId?: number;
  opponentPitcherId?: number;
};

export type PlayerBackCardParams = {
  playerId: number;
  /** The game the card was opened from; offers matchups when the user's team is in it. */
  gameTeams?: Array<{ id: number; name: string }>;
  backToMatchup?: MatchupFlowBaseParams & { mode: MatchupMode };
  backToLiveScores?: { highlightTeamId?: number };
  backToGamePrediction?: GamePredictionRouteParams;
};

export type RootStackParamList = {
  Home: undefined;
  LiveScores: { highlightTeamId?: number };
  BatterMatchup: MatchupRouteParams;
  PitcherMatchup: MatchupRouteParams;
  MatchupDetail: { batterId: number; pitcherId: number; mode: MatchupMode };
  GamePrediction: GamePredictionRouteParams;
  PlayerBackCard: PlayerBackCardParams;
  PredictionHistory: { teamId: number };
  SeasonBuilder: { teamId: number } | undefined;
  SeasonSim: { teamId: number; moves?: import('../projection').RosterMoves } | undefined;
};

export type HomeScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Home'>;
export type LiveScoresScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'LiveScores'>;
export type LiveScoresScreenRouteProp = RouteProp<RootStackParamList, 'LiveScores'>;
export type MatchupDetailScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'MatchupDetail'>;
export type MatchupDetailScreenRouteProp = RouteProp<RootStackParamList, 'MatchupDetail'>;
export type GamePredictionScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'GamePrediction'>;
export type GamePredictionScreenRouteProp = RouteProp<RootStackParamList, 'GamePrediction'>;
export type PlayerBackCardScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'PlayerBackCard'>;
export type PlayerBackCardScreenRouteProp = RouteProp<RootStackParamList, 'PlayerBackCard'>;
export type PredictionHistoryScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'PredictionHistory'>;
export type PredictionHistoryScreenRouteProp = RouteProp<RootStackParamList, 'PredictionHistory'>;
export type SeasonBuilderScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'SeasonBuilder'>;
export type SeasonBuilderScreenRouteProp = RouteProp<RootStackParamList, 'SeasonBuilder'>;
export type SeasonSimScreenNavigationProp = NativeStackNavigationProp<RootStackParamList, 'SeasonSim'>;
export type SeasonSimScreenRouteProp = RouteProp<RootStackParamList, 'SeasonSim'>;
