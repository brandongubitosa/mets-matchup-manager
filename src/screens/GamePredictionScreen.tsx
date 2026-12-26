import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, RADIUS, FONT_SIZE, SHADOW, MLB_TEAMS } from '../constants';
import { AnimatedCard, BullpenFatigueCard, ScreenHeader, TeamLogo, UmpireCard, WeatherCard } from '../components';
import {
  GamePredictionScreenNavigationProp,
  GamePredictionScreenRouteProp,
  GamePredictionResult,
  BatterPredictionItem,
  TeamBullpenStatus,
  TeamPredictionData,
  TeamStaffStats,
} from '../types';
import {
  getGameWeather,
  getLiveScores,
  getTeamBullpenFatigue,
  getUmpireStats,
  predictGame,
  type GameWeather,
  type UmpireStats,
} from '../services/mlbApi';
import { savePredictionRecord } from '../services/storage';
import { confidenceLevel } from '../utils/confidence';
import { formTag } from '../utils/form';
import { toPredictionRecord } from '../utils/predictionRecord';

type Props = {
  navigation: GamePredictionScreenNavigationProp;
  route: GamePredictionScreenRouteProp;
};

const WinProbabilityBar: React.FC<{
  homeProb: number;
  homeAbbr: string;
  awayAbbr: string;
  homeTeamId: number;
  awayTeamId: number;
}> = ({ homeProb, homeAbbr, awayAbbr, homeTeamId, awayTeamId }) => {
  const homePct = Math.round(homeProb * 100);
  const awayPct = 100 - homePct;

  return (
    <View style={barStyles.container}>
      <View style={barStyles.labelRow}>
        <View style={barStyles.labelSide}>
          <TeamLogo teamId={awayTeamId} size={24} />
          <Text style={barStyles.abbr}>{awayAbbr}</Text>
          <Text style={barStyles.pct}>{awayPct}%</Text>
        </View>
        <Text style={barStyles.middle}>WIN PROBABILITY</Text>
        <View style={[barStyles.labelSide, { flexDirection: 'row-reverse' }]}>
          <TeamLogo teamId={homeTeamId} size={24} />
          <Text style={barStyles.abbr}>{homeAbbr}</Text>
          <Text style={barStyles.pct}>{homePct}%</Text>
        </View>
      </View>
      <View style={barStyles.track}>
        <View style={[barStyles.awayFill, { flex: awayPct }]} />
        <View style={[barStyles.homeFill, { flex: homePct }]} />
      </View>
    </View>
  );
};

const barStyles = StyleSheet.create({
  container: {
    marginTop: SPACING.md,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  labelSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flex: 1,
  },
  abbr: {
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    color: COLORS.white,
  },
  pct: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '800',
    color: COLORS.white,
  },
  middle: {
    fontSize: FONT_SIZE.xs,
    color: 'rgba(255,255,255,0.7)',
    letterSpacing: 1,
    fontWeight: '600',
    textAlign: 'center',
    flex: 1,
  },
  track: {
    flexDirection: 'row',
    height: 12,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  awayFill: {
    backgroundColor: COLORS.secondary,
  },
  homeFill: {
    backgroundColor: COLORS.success,
  },
});

const PitcherStatsCard: React.FC<{
  label: string;
  team: TeamPredictionData;
  hasEdge: boolean;
  onPress?: () => void;
}> = ({ label, team: { pitcher, pitcherStats }, hasEdge, onPress }) => {
  const hand = pitcher?.pitchHand?.code;
  const stats = [
    ['ERA', pitcherStats?.era ?? '—'],
    ...(pitcherStats?.fip ? [['FIP', pitcherStats.fip]] : []),
    ['WHIP', pitcherStats?.whip ?? '—'],
    ['K', pitcherStats?.strikeouts ?? '—'],
  ];
  return (
    <TouchableOpacity
      style={[pitcherStyles.card, hasEdge && pitcherStyles.edgeCard]}
      activeOpacity={0.85}
      onPress={onPress}
      disabled={!onPress}
    >
      {hasEdge && (
        <View style={pitcherStyles.edgeBadge}>
          <Text style={pitcherStyles.edgeBadgeText}>EDGE</Text>
        </View>
      )}
      <Text style={pitcherStyles.label}>{label}</Text>
      <Text style={pitcherStyles.name} numberOfLines={1}>{pitcher?.fullName ?? 'TBD'}</Text>
      {hand && (
        <View style={pitcherStyles.handBadge}>
          <Text style={pitcherStyles.handText}>{hand === 'R' ? 'RHP' : 'LHP'}</Text>
        </View>
      )}
      <View style={pitcherStyles.stats}>
        {stats.map(([name, value]) => (
          <View key={name} style={pitcherStyles.stat}>
            <Text style={[pitcherStyles.statVal, hasEdge && pitcherStyles.edgeText]}>{value}</Text>
            <Text style={pitcherStyles.statLabel}>{name}</Text>
          </View>
        ))}
      </View>
    </TouchableOpacity>
  );
};

const pitcherStyles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    ...SHADOW.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    position: 'relative',
  },
  edgeCard: {
    borderColor: COLORS.success,
    borderWidth: 2,
  },
  edgeBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: COLORS.success,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  edgeBadgeText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  label: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    letterSpacing: 1,
    fontWeight: '600',
    marginBottom: SPACING.xs,
    textTransform: 'uppercase',
  },
  name: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginBottom: SPACING.xs,
  },
  handBadge: {
    backgroundColor: `${COLORS.primary}15`,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    marginBottom: SPACING.sm,
  },
  handText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.primary,
    fontWeight: '700',
  },
  stats: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    justifyContent: 'space-around',
  },
  stat: {
    alignItems: 'center',
  },
  statVal: {
    fontSize: FONT_SIZE.md,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  edgeText: {
    color: COLORS.success,
  },
  statLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
});

const opsSourceLabel = (item: BatterPredictionItem): string => {
  const hasH2H = item.h2hAtBats >= 2;
  const hasRecent = item.recentOPS !== undefined;
  if (hasH2H && hasRecent) return 'H2H Blend';
  if (hasH2H) return 'H2H+Season';
  if (hasRecent) return 'L15 Blend';
  return 'Season';
};

const LineupRow: React.FC<{ item: BatterPredictionItem; rank: number; onPress?: () => void }> = ({
  item,
  rank,
  onPress,
}) => {
  const form = formTag(item);
  return (
    <TouchableOpacity
      style={lineupStyles.row}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.75}
    >
      <Text style={lineupStyles.rank}>{rank}</Text>
      <Text style={lineupStyles.name} numberOfLines={1}>{item.fullName}</Text>
      {form && (
        <View style={[lineupStyles.formBadge, { backgroundColor: form === 'hot' ? `${COLORS.danger}20` : `${COLORS.primary}15` }]}>
          <Text style={[lineupStyles.formText, { color: form === 'hot' ? COLORS.danger : COLORS.primary }]}>
            {form === 'hot' ? 'Hot' : 'Cold'}
          </Text>
        </View>
      )}
      <Text style={lineupStyles.h2h}>
        {item.h2hPlateAppearances > 0 ? `${item.h2hPlateAppearances} PA` : '—'}
      </Text>
      <View style={lineupStyles.opsCol}>
        <Text style={lineupStyles.ops}>{item.effectiveOPS.toFixed(3)}</Text>
        <Text style={lineupStyles.opsLabel}>{opsSourceLabel(item)}</Text>
      </View>
    </TouchableOpacity>
  );
};

const lineupStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    gap: SPACING.sm,
  },
  rank: {
    width: 20,
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
  name: {
    flex: 1,
    fontSize: FONT_SIZE.sm,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  h2h: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  formBadge: {
    paddingHorizontal: SPACING.xs,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  formText: {
    fontSize: 11,
  },
  opsCol: {
    alignItems: 'flex-end',
    width: 56,
  },
  ops: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.primary,
    textAlign: 'right',
  },
  opsLabel: {
    fontSize: 9,
    color: COLORS.textMuted,
    fontWeight: '500',
    textAlign: 'right',
  },
});

/** One team's season pitching; `other` is the opponent's, to highlight the lower ERA. */
const StaffColumn: React.FC<{ abbr: string; stats: TeamStaffStats | null; other: TeamStaffStats | null }> = ({
  abbr,
  stats,
  other,
}) => (
  <View style={styles.bullpenCard}>
    <Text style={styles.bullpenTeam}>{abbr}</Text>
    {stats ? (
      ([['ERA', stats.era], ['WHIP', stats.whip], ['K', stats.strikeouts]] as const).map(([label, value]) => {
        const better = label === 'ERA' && parseFloat(stats.era) < parseFloat(other?.era ?? '99');
        return (
          <View key={label} style={styles.bullpenStat}>
            <Text style={styles.bullpenStatLabel}>{label}</Text>
            <Text style={[styles.bullpenStatValue, better && styles.bullpenEdge]}>{value}</Text>
          </View>
        );
      })
    ) : (
      <Text style={styles.bullpenNA}>N/A</Text>
    )}
  </View>
);

export const GamePredictionScreen: React.FC<Props> = ({ navigation, route }) => {
  const {
    teamId,
    teamName,
    opponentTeamId,
    opponentTeamName,
    isHome,
    gameId,
    teamPitcherId,
    opponentPitcherId,
  } = route.params;

  const homeTeamId = isHome ? teamId : opponentTeamId;
  const homeTeamName = isHome ? teamName : opponentTeamName;
  const awayTeamId = isHome ? opponentTeamId : teamId;
  const awayTeamName = isHome ? opponentTeamName : teamName;
  const homePitcherId = isHome ? teamPitcherId : opponentPitcherId;
  const awayPitcherId = isHome ? opponentPitcherId : teamPitcherId;

  const homeAbbr = MLB_TEAMS[homeTeamId]?.abbreviation ?? '???';
  const awayAbbr = MLB_TEAMS[awayTeamId]?.abbreviation ?? '???';

  const [prediction, setPrediction] = useState<GamePredictionResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [homeBullpen, setHomeBullpen] = useState<TeamBullpenStatus | null>(null);
  const [awayBullpen, setAwayBullpen] = useState<TeamBullpenStatus | null>(null);
  const [bullpenLoading, setBullpenLoading] = useState(true);
  const [weather, setWeather] = useState<GameWeather | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [umpire, setUmpire] = useState<UmpireStats | null>(null);
  const [umpireLoading, setUmpireLoading] = useState(true);

  // Storage keeps the first prediction saved for each game.
  useEffect(() => {
    if (!prediction?.canRecord || prediction.isLive || !gameId) return;
    savePredictionRecord(toPredictionRecord(gameId, prediction));
  }, [prediction, gameId]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(null);

      const result = await predictGame({
        homeTeamId,
        homeTeamName,
        awayTeamId,
        awayTeamName,
        homePitcherId,
        awayPitcherId,
        gameId,
      });

      if (cancelled) return;

      if (result.success) {
        setPrediction(result.data);
      } else {
        setError(result.error);
      }
      setLoading(false);
    };

    const fetchBullpen = async () => {
      setBullpenLoading(true);
      const [homeResult, awayResult] = await Promise.all([
        getTeamBullpenFatigue(homeTeamId, homeTeamName, homePitcherId),
        getTeamBullpenFatigue(awayTeamId, awayTeamName, awayPitcherId),
      ]);
      if (!cancelled) {
        setHomeBullpen(homeResult.success ? homeResult.data : null);
        setAwayBullpen(awayResult.success ? awayResult.data : null);
        setBullpenLoading(false);
      }
    };

    const fetchWeather = async () => {
      setWeatherLoading(true);
      const scores = await getLiveScores();
      const scheduled = scores.success ? scores.data.find((g) => g.gamePk === gameId) : undefined;
      const result = scheduled
        ? await getGameWeather(homeTeamId, scheduled.gameDate)
        : { success: false as const };
      if (!cancelled) {
        setWeather(result.success ? result.data : null);
        setWeatherLoading(false);
      }
    };

    const fetchUmpire = async () => {
      if (!gameId) {
        setUmpireLoading(false);
        return;
      }
      setUmpireLoading(true);
      const result = await getUmpireStats(gameId);
      if (!cancelled) {
        setUmpire(result.success ? result.data : null);
        setUmpireLoading(false);
      }
    };

    run();
    fetchBullpen();
    fetchWeather();
    fetchUmpire();
    return () => { cancelled = true; };
  }, [homeTeamId, awayTeamId, homePitcherId, awayPitcherId, gameId, retryKey]);

  const goBack = () => navigation.goBack();

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenHeader onBack={goBack}>
          <Text style={styles.headerTitle}>Game Prediction</Text>
          <Text style={styles.headerSubtitle}>{awayAbbr} @ {homeAbbr}</Text>
        </ScreenHeader>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Analyzing matchup...</Text>
          <Text style={styles.loadingSubtext}>
            Analyzing lineups and pitching matchups...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !prediction) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenHeader onBack={goBack} />
        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>!</Text>
          <Text style={styles.errorText}>{error ?? 'Something went wrong'}</Text>
          <View style={styles.errorButtons}>
            <TouchableOpacity style={styles.retryBtn} onPress={() => setRetryKey(k => k + 1)}>
              <Text style={styles.retryBtnText}>Try Again</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.retryBtn, styles.retryBtnSecondary]} onPress={goBack}>
              <Text style={[styles.retryBtnText, styles.retryBtnTextSecondary]}>Go Back</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const {
    homeTeam,
    awayTeam,
    predictedWinner,
    homeWinProbability,
    confidence,
    keyFactors,
    isLive,
    liveGameState,
    parkFactor,
    starterEdge,
    missingData,
  } = prediction;
  const winner = predictedWinner === 'home' ? homeTeam : awayTeam;
  const winPct = Math.round((predictedWinner === 'home' ? homeWinProbability : 1 - homeWinProbability) * 100);
  const level = confidenceLevel(confidence);

  const sides = [
    { side: 'away' as const, team: awayTeam, opponent: homeTeam, abbr: awayAbbr, label: 'Away' },
    { side: 'home' as const, team: homeTeam, opponent: awayTeam, abbr: homeAbbr, label: 'Home' },
  ];

  /** The starter against the opposing leadoff hitter, or his own card while there is no lineup. */
  const openStarter = (team: TeamPredictionData, opponent: TeamPredictionData) => {
    const { pitcher } = team;
    if (!pitcher) return undefined;
    return () =>
      opponent.batters.length > 0
        ? navigation.navigate('MatchupDetail', {
            batterId: opponent.batters[0].id,
            pitcherId: pitcher.id,
            mode: 'pitcher',
          })
        : navigation.navigate('PlayerBackCard', {
            playerId: pitcher.id,
            gameTeams: [homeTeam, awayTeam].map((t) => ({ id: t.teamId, name: t.teamName })),
            backToGamePrediction: route.params,
          });
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        <ScreenHeader onBack={goBack}>
          <Text style={styles.headerTitle}>Game Prediction</Text>
          <Text style={styles.headerSubtitle}>{awayAbbr} @ {homeAbbr}</Text>
          <WinProbabilityBar
            homeProb={homeWinProbability}
            homeAbbr={homeAbbr}
            awayAbbr={awayAbbr}
            homeTeamId={homeTeamId}
            awayTeamId={awayTeamId}
          />
        </ScreenHeader>

        {isLive && liveGameState && (
          <AnimatedCard delay={0}>
            <View style={styles.liveCard}>
              <View style={styles.liveBadgeRow}>
                <View style={styles.liveDot} />
                <Text style={styles.liveBadgeText}>GAME IN PROGRESS</Text>
              </View>
              <View style={styles.liveScoreRow}>
                <View style={styles.liveTeamScore}>
                  <TeamLogo teamId={awayTeamId} size={28} />
                  <Text style={styles.liveTeamAbbr}>{awayAbbr}</Text>
                  <Text style={styles.liveScore}>{liveGameState.awayScore}</Text>
                </View>
                <View style={styles.liveInningBlock}>
                  <Text style={styles.liveInningHalf}>
                    {liveGameState.inningHalf === 'top' ? 'Top' : 'Bot'}
                  </Text>
                  <Text style={styles.liveInningNum}>{liveGameState.inning}</Text>
                </View>
                <View style={[styles.liveTeamScore, { flexDirection: 'row-reverse' }]}>
                  <TeamLogo teamId={homeTeamId} size={28} />
                  <Text style={styles.liveTeamAbbr}>{homeAbbr}</Text>
                  <Text style={styles.liveScore}>{liveGameState.homeScore}</Text>
                </View>
              </View>
              <Text style={styles.liveNote}>
                Win probability adjusted for live score (pre-game: {Math.round(
                  (predictedWinner === 'home' ? liveGameState.preGameProbability : 1 - liveGameState.preGameProbability) * 100
                )}%)
              </Text>
            </View>
          </AnimatedCard>
        )}

        <AnimatedCard delay={isLive ? 80 : 0}>
          <View style={styles.winnerSection}>
            <Text style={styles.winnerLabel}>PREDICTED WINNER</Text>
            <View style={styles.winnerRow}>
              <TeamLogo teamId={winner.teamId} size={56} />
              <View style={styles.winnerInfo}>
                <Text style={styles.winnerName}>{winner.teamName}</Text>
                <View style={styles.confidenceRow}>
                  <View style={[styles.confidenceBadge, { backgroundColor: `${level.color}20` }]}>
                    <Text style={[styles.confidenceText, { color: level.color }]}>
                      {level.label === 'Toss-Up' ? level.label : `${level.label} Confidence`}
                    </Text>
                  </View>
                  <Text style={styles.winPct}>{winPct}% to win</Text>
                </View>
              </View>
            </View>

            {missingData && (
              <Text style={styles.disclaimerText}>
                Some stats failed to load, so league averages were used. This prediction won't count toward your record.
              </Text>
            )}
            <View style={styles.disclaimer}>
              <Text style={styles.disclaimerText}>
                Model: batting-order-weighted OPS · 15-day form · H2H history · platoon splits · FIP/ERA/WHIP/K · Pythagorean run differential · last-10 momentum · park factor ({parkFactor.toFixed(2)}){isLive ? ' · live score' : ''}
              </Text>
            </View>
          </View>
        </AnimatedCard>

        <AnimatedCard delay={90}>
          <WeatherCard weather={weather} loading={weatherLoading} />
        </AnimatedCard>

        <AnimatedCard delay={95}>
          <UmpireCard stats={umpire} loading={umpireLoading} />
        </AnimatedCard>

        {(homeTeam.pitcher || awayTeam.pitcher) && (
          <AnimatedCard delay={100}>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Pitching Matchup</Text>
              <View style={styles.pitcherRow}>
                {sides.map(({ side, team, opponent, abbr, label }) => (
                  <PitcherStatsCard
                    key={side}
                    label={`${abbr} (${label})`}
                    team={team}
                    hasEdge={starterEdge === side}
                    onPress={openStarter(team, opponent)}
                  />
                ))}
              </View>
            </View>
          </AnimatedCard>
        )}

        {(homeTeam.staffStats || awayTeam.staffStats) && (
          <AnimatedCard delay={150}>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Pitching comparison</Text>
              <View style={styles.bullpenRow}>
                <StaffColumn abbr={awayAbbr} stats={awayTeam.staffStats} other={homeTeam.staffStats} />
                <View style={styles.bullpenDivider} />
                <StaffColumn abbr={homeAbbr} stats={homeTeam.staffStats} other={awayTeam.staffStats} />
              </View>
              <Text style={styles.bullpenNote}>Team season pitching stats (starters + relievers)</Text>
            </View>
          </AnimatedCard>
        )}

        <AnimatedCard delay={175}>
          <BullpenFatigueCard
            homeTeam={homeBullpen}
            awayTeam={awayBullpen}
            homeAbbr={homeAbbr}
            awayAbbr={awayAbbr}
            loading={bullpenLoading}
          />
        </AnimatedCard>

        <AnimatedCard delay={200}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Key Factors</Text>
            {keyFactors.map((factor, i) => (
              <View key={i} style={styles.factorRow}>
                <Text style={styles.factorDot}>•</Text>
                <Text style={styles.factorText}>{factor}</Text>
              </View>
            ))}
          </View>
        </AnimatedCard>

        {sides.map(({ side, team, opponent, abbr }, i) => (
          <AnimatedCard key={side} delay={300 + i * 100}>
            <View style={styles.section}>
              <View style={styles.lineupHeader}>
                <TeamLogo teamId={team.teamId} size={24} />
                <Text style={styles.sectionTitle}>{abbr} Lineup</Text>
                <Text style={styles.lineupOPSHeader}>EFF. OPS</Text>
              </View>
              {team.batters.map((b, order) => (
                <LineupRow
                  key={b.id}
                  item={b}
                  rank={order + 1}
                  onPress={
                    opponent.pitcher
                      ? () =>
                          navigation.navigate('MatchupDetail', {
                            batterId: b.id,
                            pitcherId: opponent.pitcher!.id,
                            mode: 'batter',
                          })
                      : undefined
                  }
                />
              ))}
              <View style={styles.lineupTotal}>
                <Text style={styles.lineupTotalLabel}>Projected Lineup OPS</Text>
                <Text style={styles.lineupTotalValue}>{team.offensiveScore.toFixed(3)}</Text>
              </View>
            </View>
          </AnimatedCard>
        ))}

        <TouchableOpacity
          style={styles.backButton}
          onPress={goBack}
          activeOpacity={0.8}
        >
          <Text style={styles.backButtonText}>{'< Back to Home'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerTitle: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '800',
    textAlign: 'center',
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  loadingText: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: SPACING.md,
  },
  loadingSubtext: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.sm,
    textAlign: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: SPACING.md,
  },
  errorText: {
    fontSize: FONT_SIZE.base,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
  errorButtons: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  retryBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  retryBtnSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  retryBtnText: {
    color: COLORS.white,
    fontWeight: '600',
    fontSize: FONT_SIZE.base,
  },
  retryBtnTextSecondary: {
    color: COLORS.textSecondary,
  },
  liveCard: {
    backgroundColor: '#0A0A0A',
    margin: SPACING.md,
    marginBottom: 0,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    ...SHADOW.md,
  },
  liveBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
  },
  liveBadgeText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    color: COLORS.danger,
    letterSpacing: 1.2,
  },
  liveScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  liveTeamScore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  liveTeamAbbr: {
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    color: COLORS.white,
  },
  liveScore: {
    fontSize: FONT_SIZE.xxxl,
    fontWeight: '900',
    color: COLORS.white,
  },
  liveInningBlock: {
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
  },
  liveInningHalf: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    lineHeight: 12,
  },
  liveInningNum: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.7)',
  },
  liveNote: {
    fontSize: FONT_SIZE.xs,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  winnerSection: {
    backgroundColor: COLORS.white,
    margin: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    ...SHADOW.md,
  },
  winnerLabel: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  winnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  winnerInfo: {
    flex: 1,
  },
  winnerName: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  confidenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  confidenceBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  confidenceText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  winPct: {
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  disclaimer: {
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  disclaimerText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  section: {
    backgroundColor: COLORS.white,
    margin: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    ...SHADOW.sm,
  },
  sectionTitle: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    flex: 1,
    marginBottom: SPACING.md,
  },
  pitcherRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  factorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  factorDot: {
    fontSize: FONT_SIZE.base,
    color: COLORS.primary,
    fontWeight: '700',
    lineHeight: 20,
  },
  factorText: {
    flex: 1,
    fontSize: FONT_SIZE.sm,
    color: COLORS.textPrimary,
    lineHeight: 20,
  },
  lineupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  lineupOPSHeader: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 1,
    width: 44,
    textAlign: 'right',
  },
  lineupTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  lineupTotalLabel: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  lineupTotalValue: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '800',
    color: COLORS.primary,
  },
  backButton: {
    backgroundColor: COLORS.primary,
    margin: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    ...SHADOW.sm,
  },
  backButtonText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  bullpenRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: SPACING.sm,
  },
  bullpenCard: {
    flex: 1,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  bullpenTeam: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  bullpenStat: {
    flexDirection: 'row',
    gap: SPACING.xs,
    alignItems: 'center',
  },
  bullpenStatLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    fontWeight: '600',
    width: 32,
    textAlign: 'right',
  },
  bullpenStatValue: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.textPrimary,
    minWidth: 40,
  },
  bullpenEdge: {
    color: COLORS.success,
  },
  bullpenDivider: {
    width: 1,
    backgroundColor: COLORS.borderLight,
    marginHorizontal: SPACING.md,
    alignSelf: 'stretch',
  },
  bullpenNA: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  bullpenNote: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.sm,
    fontStyle: 'italic',
  },
});
