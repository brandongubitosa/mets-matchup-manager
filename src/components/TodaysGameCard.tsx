import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SPACING, RADIUS, FONT_SIZE, SHADOW, MLB_TEAMS } from '../constants';
import { NO_GAME_SCHEDULED_TODAY } from '../services/mlbApi';
import { useTodaysGame, useGameLineup } from '../hooks';
import { TodaysGame, Player, LineupPlayer } from '../types';
import { formatGameTime } from '../utils/format';
import { PulsingDot } from './PulsingDot';
import { TeamLogo } from './TeamLogo';
import { SkeletonGameCard } from './SkeletonLoader';

interface TodaysGameCardProps {
  teamId: number;
  teamName: string;
  onViewMatchups: (opponentId: number, opponentName: string) => void;
  onPredictGame: (game: TodaysGame, opposingPitcher: Player | null) => void;
  onPlayerPress: (playerId: number, opponentTeamId: number, opponentTeamName: string) => void;
}

const abbrOf = (teamId: number): string => MLB_TEAMS[teamId]?.abbreviation ?? '???';

const Message: React.FC<{ title: string; text: string; action: string; onPress: () => void }> = ({
  title,
  text,
  action,
  onPress,
}) => (
  <View style={styles.container}>
    <View style={styles.noGameContent}>
      <Text style={styles.noGameTitle}>{title}</Text>
      <Text style={styles.noGameText}>{text}</Text>
      <TouchableOpacity onPress={onPress} style={styles.retryButton} activeOpacity={0.7} accessibilityRole="button">
        <Text style={styles.retryText}>{action}</Text>
      </TouchableOpacity>
    </View>
  </View>
);

const TeamColumn: React.FC<{
  teamId: number;
  isHome: boolean;
  score?: number;
  result: 'W' | 'L' | null;
}> = ({ teamId, isHome, score, result }) => (
  <View style={styles.teamInfo}>
    <TeamLogo teamId={teamId} size={40} />
    <Text style={styles.teamAbbr}>{abbrOf(teamId)}</Text>
    {score !== undefined ? (
      <Text style={[styles.scoreText, result === 'W' && styles.scoreWinner, result === 'L' && styles.scoreLoser]}>
        {score}
      </Text>
    ) : (
      <View style={[styles.homeAwayBadge, isHome && styles.homeAwayBadgeActive]}>
        <Text style={[styles.homeAway, isHome && styles.homeAwayActive]}>{isHome ? 'HOME' : 'AWAY'}</Text>
      </View>
    )}
    {result && (
      <View style={[styles.resultBadge, result === 'W' ? styles.resultWin : styles.resultLoss]}>
        <Text style={styles.resultBadgeText}>{result}</Text>
      </View>
    )}
  </View>
);

const StarterColumn: React.FC<{
  teamId: number;
  pitcher?: { id: number; fullName: string };
  hand?: string;
  alignRight?: boolean;
  onPress: (playerId: number) => void;
}> = ({ teamId, pitcher, hand, alignRight, onPress }) => (
  <View style={[styles.pitcherCol, alignRight && styles.pitcherColRight]}>
    <Text style={styles.pitcherColLabel}>{abbrOf(teamId)} SP</Text>
    {pitcher ? (
      <>
        <TouchableOpacity onPress={() => onPress(pitcher.id)} activeOpacity={0.75}>
          <Text style={styles.pitcherColName} numberOfLines={1} ellipsizeMode="tail">
            {pitcher.fullName.split(' ').slice(1).join(' ') || pitcher.fullName}
          </Text>
        </TouchableOpacity>
        {hand && <Text style={styles.pitcherHandLabel}>{hand === 'R' ? 'RHP' : 'LHP'}</Text>}
      </>
    ) : (
      <Text style={styles.pitcherColTBD}>TBD</Text>
    )}
  </View>
);

const LineupCell: React.FC<{
  order: number;
  batter?: LineupPlayer;
  alignRight?: boolean;
  onPress: (playerId: number) => void;
}> = ({ order, batter, alignRight, onPress }) => (
  <TouchableOpacity
    style={[styles.lineupBatter, alignRight && styles.lineupBatterRight]}
    onPress={() => batter && onPress(batter.playerId)}
    disabled={!batter}
    activeOpacity={0.7}
  >
    <Text style={styles.lineupBatOrder}>{order}</Text>
    <Text style={[styles.lineupBatName, batter && styles.lineupBatNameTappable]} numberOfLines={1}>
      {batter ? batter.fullName.split(' ').slice(-1)[0] : '—'}
    </Text>
    <Text style={styles.lineupBatPos}>{batter?.position ?? ''}</Text>
  </TouchableOpacity>
);

export const TodaysGameCard: React.FC<TodaysGameCardProps> = ({
  teamId,
  teamName,
  onViewMatchups,
  onPredictGame,
  onPlayerPress,
}) => {
  const { game, opposingPitcher, loading, error, refetch } = useTodaysGame(teamId);
  const [refreshing, setRefreshing] = React.useState(false);
  const [lineupRefreshCounter, setLineupRefreshCounter] = React.useState(0);
  const handleRefresh = React.useCallback(async () => {
    setRefreshing(true);
    await refetch(true);
    setLineupRefreshCounter((c) => c + 1);
    setRefreshing(false);
  }, [refetch]);
  const { homeLineup, awayLineup, loading: lineupLoading } = useGameLineup(game?.gameId, lineupRefreshCounter);

  if (loading) return <SkeletonGameCard />;
  if (error && error !== NO_GAME_SCHEDULED_TODAY) {
    return <Message title="Couldn't load schedule" text={error} action="Try again" onPress={() => refetch(true)} />;
  }
  if (!game) {
    return (
      <Message
        title="No Game Today"
        text={`${teamName} doesn't have a game scheduled for today.`}
        action="Refresh"
        onPress={() => refetch(true)}
      />
    );
  }

  const { opponent, isHome, status } = game;
  const myLineup = isHome ? homeLineup : awayLineup;
  const oppLineup = isHome ? awayLineup : homeLineup;
  const isFinal = status === 'Final';
  const isLive = status === 'Live';
  const isOff = status === 'Postponed' || status === 'Cancelled';
  const showScore = isFinal || isLive;

  const myScore = isHome ? game.homeScore : game.awayScore;
  const oppScore = isHome ? game.awayScore : game.homeScore;
  const decided = isFinal && myScore !== undefined && oppScore !== undefined && myScore !== oppScore;
  const iWon = decided && myScore > oppScore;
  const openPlayer = (playerId: number) => onPlayerPress(playerId, opponent.id, opponent.name);

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={isFinal ? ['#374151', '#4B5563'] : [COLORS.primaryDark, COLORS.primary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.header}
      >
        <View style={styles.headerLeft}>
          {isLive && <PulsingDot size={8} color={COLORS.success} />}
          {isFinal ? (
            <View style={styles.finalBadge}>
              <Text style={styles.finalBadgeText}>FINAL</Text>
            </View>
          ) : (
            <Text style={styles.headerTitle}>{status === 'Preview' ? "TODAY'S GAME" : status.toUpperCase()}</Text>
          )}
        </View>
        <Text style={styles.gameTime}>{showScore || isOff ? '' : formatGameTime(game.gameTime)}</Text>
      </LinearGradient>

      <View style={styles.matchupRow}>
        <TeamColumn
          teamId={teamId}
          isHome={isHome}
          score={showScore ? myScore : undefined}
          result={decided ? (iWon ? 'W' : 'L') : null}
        />
        <View style={styles.vsContainer}>
          <Text style={styles.vsText}>{showScore ? '–' : 'VS'}</Text>
        </View>
        <TeamColumn
          teamId={opponent.id}
          isHome={!isHome}
          score={showScore ? oppScore : undefined}
          result={decided ? (iWon ? 'L' : 'W') : null}
        />
      </View>

      <View style={styles.dualPitcherRow}>
        <StarterColumn
          teamId={teamId}
          pitcher={game.myProbablePitcher}
          hand={game.myProbablePitcher?.pitchHand}
          onPress={openPlayer}
        />
        <View style={styles.pitcherColDivider} />
        <StarterColumn
          teamId={opponent.id}
          pitcher={opposingPitcher ?? undefined}
          hand={opposingPitcher?.pitchHand?.code}
          alignRight
          onPress={openPlayer}
        />
      </View>

      <View style={styles.lineupSection}>
        <View style={styles.lineupHeaderRow}>
          <View style={styles.lineupHeaderCol}>
            <TeamLogo teamId={teamId} size={16} />
            <Text style={styles.lineupHeaderAbbr}>{abbrOf(teamId)}</Text>
          </View>
          <View style={styles.lineupHeaderDivider} />
          <View style={[styles.lineupHeaderCol, styles.lineupHeaderColRight]}>
            <Text style={styles.lineupHeaderAbbr}>{abbrOf(opponent.id)}</Text>
            <TeamLogo teamId={opponent.id} size={16} />
          </View>
        </View>

        {lineupLoading ? (
          <View style={styles.lineupLoading}>
            <ActivityIndicator size="small" color={COLORS.textMuted} />
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.lineupScrollContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.primary} />
            }
          >
            {myLineup.length === 0 || oppLineup.length === 0 ? (
              <View style={styles.lineupTbd}>
                <Text style={styles.lineupTbdText}>Official lineups not yet posted</Text>
              </View>
            ) : (
              Array.from({ length: 9 }, (_, i) => (
                <View key={i} style={styles.lineupPairRow}>
                  <LineupCell order={i + 1} batter={myLineup[i]} onPress={openPlayer} />
                  <View style={styles.lineupPairDivider} />
                  <LineupCell order={i + 1} batter={oppLineup[i]} alignRight onPress={openPlayer} />
                </View>
              ))
            )}
          </ScrollView>
        )}
      </View>

      {!isFinal && !isOff && (
        <View style={styles.buttonsRow}>
          <TouchableOpacity
            style={styles.viewMatchupsButton}
            onPress={() => onViewMatchups(opponent.id, opponent.name)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`View matchups against ${opponent.name}`}
          >
            <LinearGradient
              colors={[COLORS.secondary, COLORS.secondaryLight]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.viewMatchupsGradient}
            >
              <Text style={styles.viewMatchupsText}>vs {abbrOf(opponent.id)} Matchups</Text>
              <Text style={styles.viewMatchupsArrow}>›</Text>
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.predictButton}
            onPress={() => onPredictGame(game, opposingPitcher)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Predict game outcome"
          >
            <Text style={styles.predictButtonText}>Predict</Text>
            <Text style={styles.predictButtonArrow}>›</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    ...SHADOW.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerTitle: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: 1.5,
  },
  gameTime: {
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    color: COLORS.secondaryLight,
  },
  matchupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  teamInfo: {
    alignItems: 'center',
    flex: 1,
  },
  teamAbbr: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: SPACING.xs,
  },
  homeAwayBadge: {
    marginTop: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.borderLight,
  },
  homeAwayBadgeActive: {
    backgroundColor: `${COLORS.primary}15`,
  },
  homeAway: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    letterSpacing: 1,
    fontWeight: '600',
  },
  homeAwayActive: {
    color: COLORS.primary,
  },
  vsContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  vsText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    fontWeight: '800',
  },

  // ── Dual pitcher row (compact) ───────────────────────────────────────────
  dualPitcherRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  pitcherCol: {
    flex: 1,
    paddingVertical: SPACING.xs + 2,
    paddingHorizontal: SPACING.sm,
    alignItems: 'flex-start',
  },
  pitcherColRight: {
    alignItems: 'flex-end',
  },
  pitcherColDivider: {
    width: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.xs,
  },
  pitcherColLabel: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  pitcherColName: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.primary,
    textDecorationLine: 'underline',
  },
  pitcherColTBD: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  pitcherHandLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginTop: 2,
  },

  // ── Lineup section (compact) ─────────────────────────────────────────────
  lineupSection: {
    flex: 1,
    overflow: 'hidden',
  },
  lineupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    backgroundColor: COLORS.background,
  },
  lineupHeaderCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  lineupHeaderColRight: {
    justifyContent: 'flex-end',
  },
  lineupHeaderAbbr: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: 0.5,
  },
  lineupHeaderDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: COLORS.borderLight,
  },
  lineupLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: SPACING.lg,
  },
  lineupScrollContent: {
    paddingBottom: SPACING.sm,
  },
  lineupTbd: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  lineupTbdText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  lineupPairRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  lineupBatter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 1,
    gap: SPACING.xs,
  },
  lineupBatterRight: {
    justifyContent: 'flex-end',
  },
  lineupPairDivider: {
    width: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: 2,
  },
  lineupBatOrder: {
    width: 14,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  lineupBatName: {
    flex: 1,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  lineupBatNameTappable: {
    color: COLORS.primary,
  },
  lineupBatPos: {
    fontSize: 10,
    fontWeight: '500',
    color: COLORS.textMuted,
    width: 22,
    textAlign: 'center',
  },
  buttonsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  viewMatchupsButton: {
    flex: 1,
    overflow: 'hidden',
  },
  viewMatchupsGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
    gap: SPACING.xs,
  },
  viewMatchupsText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: FONT_SIZE.md,
  },
  viewMatchupsArrow: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  predictButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    backgroundColor: COLORS.background,
    gap: SPACING.xs,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.borderLight,
  },
  predictButtonText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: FONT_SIZE.sm,
  },
  predictButtonArrow: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  noGameContent: {
    alignItems: 'center',
    padding: SPACING.lg,
  },
  noGameTitle: {
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  noGameText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.borderLight,
    borderRadius: RADIUS.sm,
  },
  retryText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  finalBadge: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  finalBadgeText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 1.5,
  },
  scoreText: {
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  scoreWinner: {
    color: COLORS.success,
  },
  scoreLoser: {
    color: COLORS.textMuted,
  },
  resultBadge: {
    marginTop: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  resultWin: {
    backgroundColor: COLORS.success,
  },
  resultLoss: {
    backgroundColor: COLORS.danger,
  },
  resultBadgeText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '900',
    color: COLORS.white,
  },
});
