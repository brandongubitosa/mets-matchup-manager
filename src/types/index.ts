// timing
export interface Player {
  id: number;
  fullName: string;
  firstName: string;
  lastName: string;
  primaryNumber?: string;
  position: {
    code: string;
    name: string;
    type: string;
    abbreviation: string;
  };
  batSide?: {
    code: string;
    description: string;
  };
  pitchHand?: {
    code: string;
    description: string;
  };
}

export interface MatchupStats {
  gamesPlayed: number;
  /** Plate appearances (when provided by MLB vs-pitcher splits). */
  plateAppearances?: number;
  atBats: number;
  hits: number;
  doubles: number;
  triples: number;
  homeRuns: number;
  rbi: number;
  walks: number;
  strikeouts: number;
  avg: string;
  obp: string;
  slg: string;
  ops: string;
}

export interface PitchTypeStats {
  pitchType: string;
  pitchCode: string;
  atBats: number;
  hits: number;
  avg: string;
  whiffs: number;
  swings: number;
  whiffRate: string;
}

export interface PitcherArsenalPitch {
  pitchCode: string;
  pitchName: string;
  usagePct: number;   // 0–1
  avgVelocity: number;
}

export interface PitchArsenalMatchup {
  pitcher: PitcherArsenalPitch;
  batterStats?: PitchTypeStats; // undefined if no recorded ABs vs this pitch
}

export interface MatchupResult {
  batter: Player;
  pitcher: Player;
  stats: MatchupStats;
  seasonStats?: MatchupStats;
}

export interface TodaysGame {
  gameId: number;
  homeTeam: {
    id: number;
    name: string;
  };
  awayTeam: {
    id: number;
    name: string;
  };
  gameTime: string;
  isHome: boolean;
  opponent: {
    id: number;
    name: string;
  };
  probablePitcher?: {
    id: number;
    fullName: string;
  };
  myProbablePitcher?: {
    id: number;
    fullName: string;
    pitchHand?: string;
  };
  status: 'Preview' | 'Live' | 'Final' | 'Postponed' | 'Delayed' | 'Cancelled';
  homeScore?: number;
  awayScore?: number;
}

export interface RosterPlayer extends Player {
  jerseyNumber: string;
  status: {
    code: string;
    description: string;
  };
}

export interface MLBRosterResponse {
  roster: Array<{
    person: {
      id: number;
      fullName: string;
      firstName?: string;
      lastName?: string;
    };
    jerseyNumber: string;
    position: {
      code: string;
      name: string;
      type: string;
      abbreviation: string;
    };
    status: {
      code: string;
      description: string;
    };
  }>;
}

export interface MLBPlayerResponse {
  people: Array<{
    id: number;
    fullName: string;
    firstName: string;
    lastName: string;
    primaryNumber?: string;
    primaryPosition: {
      code: string;
      name: string;
      type: string;
      abbreviation: string;
    };
    batSide?: {
      code: string;
      description: string;
    };
    pitchHand?: {
      code: string;
      description: string;
    };
  }>;
}

export interface MLBHittingStat {
  gamesPlayed?: number;
  plateAppearances?: number;
  atBats?: number;
  hits?: number;
  doubles?: number;
  triples?: number;
  homeRuns?: number;
  rbi?: number;
  baseOnBalls?: number;
  strikeOuts?: number;
  hitByPitch?: number;
  sacFlies?: number;
  avg?: string;
  obp?: string;
  slg?: string;
  ops?: string;
}

export interface MLBStatsResponse {
  stats: Array<{ splits: Array<{ stat: MLBHittingStat }> }>;
}

export interface PitcherSeasonStats {
  era: string;
  whip: string;
  strikeouts: number;
  walks: number;
  inningsPitched: string;
  gamesStarted: number;
  gamesPlayed?: number;
  wins?: number;
  losses?: number;
  saves?: number;
  fip?: string;
}

export interface BatterPredictionItem {
  id: number;
  fullName: string;
  batSide?: { code: string; description: string };
  seasonOPS: number;
  recentOPS?: number;    // last-15-day OPS
  recentGames?: number;  // games sampled in recent window
  h2hOPS: number;
  h2hAtBats: number;
  /** Career PA vs this pitcher (same source as MatchupDetail career H2H). */
  h2hPlateAppearances: number;
  effectiveOPS: number;
  platoonAdvantage: 'advantage' | 'disadvantage' | 'neutral' | 'switch';
  /** The stats request failed and league averages were used. */
  failed?: boolean;
}

export interface LineupPlayer {
  battingOrder: number; // 1–9
  playerId: number;
  fullName: string;
  position: string; // position abbreviation
}

export interface TeamStaffStats {
  era: string;
  whip: string;
  strikeouts: number;
  walks: number;
  rsPerGame?: number;
  raPerGame?: number;
}

export interface TeamPredictionData {
  teamId: number;
  teamName: string;
  pitcher: Player | null;
  pitcherStats: PitcherSeasonStats | null;
  pitcherRecentEra?: string; // last-21-day ERA
  batters: BatterPredictionItem[];
  offensiveScore: number;
  staffStats: TeamStaffStats | null;
  /** Some stats failed to load, so league averages stand in for them. */
  missingData: boolean;
}

export interface LiveGameState {
  homeScore: number;
  awayScore: number;
  inning: number;
  inningHalf: string;
  preGameProbability: number; // probability before live adjustment
}

export interface GamePredictionResult {
  homeTeam: TeamPredictionData;
  awayTeam: TeamPredictionData;
  predictedWinner: 'home' | 'away';
  homeWinProbability: number;
  confidence: number;
  keyFactors: string[];
  isLive: boolean;
  liveGameState?: LiveGameState;
  parkFactor: number;
  /** Which side has the better starter, regardless of who is predicted to win. */
  starterEdge: 'home' | 'away' | null;
  /** False once the game is over or called off, or if some stats failed to load. */
  canRecord: boolean;
  missingData: boolean;
}

export interface PredictionRecord {
  gameId: number;
  date: string;                           // 'YYYY-MM-DD' local date
  homeTeamId: number;
  homeTeamName: string;
  awayTeamId: number;
  awayTeamName: string;
  predictedWinner: 'home' | 'away';
  homeWinProbability: number;
  confidence: number;
  actualWinner: 'home' | 'away' | null;  // null until game is final
  actualHomeScore: number | null;
  actualAwayScore: number | null;
  isCorrect: boolean | null;             // null until result is known
  savedAt: string;                       // ISO timestamp
}

export interface BatterSplitEntry {
  code: string;         // 'h' | 'a' | 'vl' | 'vr'
  description: string;  // 'Home Games' | 'Away Games' | 'vs Left' | 'vs Right'
  atBats: number;
  hits: number;
  homeRuns: number;
  rbi: number;
  strikeouts: number;
  walks: number;
  avg: string;
  obp: string;
  slg: string;
  ops: string;
}

export interface RecentBatterStats extends MatchupStats {
  games: number;
}

export interface RecentPitcherStats {
  games: number;
  inningsPitched: string;
  earnedRuns: number;
  strikeouts: number;
  walks: number;
  hits: number;
  era: string;
  whip: string;
}

export interface HotZone {
  zone: string;
  value: string; // batting average e.g. ".350"
}

export interface LiveGame {
  gamePk: number;
  gameDate: string;
  status: {
    abstractGameState: string;
    detailedState: string;
    statusCode: string;
    /** One letter: P preview, I in progress, F final, D postponed, C cancelled. */
    codedGameState?: string;
  };
  homeTeam: { id: number; name: string };
  awayTeam: { id: number; name: string };
  homeScore: number;
  awayScore: number;
  homeHits: number | null;
  awayHits: number | null;
  homeErrors: number | null;
  awayErrors: number | null;
  currentInning: number | null;
  currentInningOrdinal: string | null;
  inningHalf: 'top' | 'bottom' | null;
  outs: number | null;
  homeProbablePitcher?: { id: number; fullName: string };
  awayProbablePitcher?: { id: number; fullName: string };
}

export type ApiResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

/** A reliever who pitched in the last week. */
export interface BullpenPitcherStatus {
  playerId: number;
  fullName: string;
  daysRest: number;
  inningsPitched: string;
  numberOfPitches: number;
  status: 'available' | 'limited' | 'unavailable';
}

export interface TeamBullpenStatus {
  teamId: number;
  teamName: string;
  pitchers: BullpenPitcherStatus[];
  /** Relievers who did not pitch in the last week. */
  restedCount: number;
  /** Pitchers whose recent games could not be loaded. */
  uncheckedCount: number;
}

export * from './navigation';
