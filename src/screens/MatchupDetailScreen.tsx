import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, SPACING, RADIUS, FONT_SIZE, SHADOW } from '../constants';
import {
  AnimatedCard,
  BatterSplitsCard,
  DataCard,
  PitchArsenalCard,
  RecentFormCard,
  ScreenHeader,
  SkeletonStatsTable,
  SprayChartCard,
  StatBar,
  StatsTable,
  StrikeZoneChart,
} from '../components';
import { MatchupDetailScreenNavigationProp, MatchupDetailScreenRouteProp } from '../types';
import {
  getBatterHotZones,
  getBatterRecentForm,
  getBatterSplits,
  getBatterSprayChart,
  getBatterVsPitcher,
  getPitchArsenalMatchup,
  getPitcherRecentForm,
  getPitcherSeasonStats,
} from '../services/mlbApi';
import { getHeadshotUrl } from '../utils/headshot';

type MatchupDetailScreenProps = {
  navigation: MatchupDetailScreenNavigationProp;
  route: MatchupDetailScreenRouteProp;
};

const percent = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

const loadMatchup = async (batterId: number, pitcherId: number) => {
  const [matchup, zones, arsenal, batterForm, pitcherForm, splits, spray, pitcherSeason] = await Promise.all([
    getBatterVsPitcher(batterId, pitcherId),
    getBatterHotZones(batterId),
    getPitchArsenalMatchup(pitcherId, batterId),
    getBatterRecentForm(batterId),
    getPitcherRecentForm(pitcherId),
    getBatterSplits(batterId),
    getBatterSprayChart(batterId),
    getPitcherSeasonStats(pitcherId),
  ]);
  if (!matchup.success) return matchup;
  // Each of the rest has its own card, which says so when its data is missing.
  return {
    ...matchup.data,
    success: true as const,
    zones: zones.success ? zones.data : [],
    arsenal: arsenal.success ? arsenal.data : [],
    batterForm: batterForm.success ? batterForm.data : null,
    pitcherForm: pitcherForm.success ? pitcherForm.data : null,
    splits: splits.success ? splits.data : [],
    spray: spray.success ? spray.data : null,
    pitcherSeason: pitcherSeason.success ? pitcherSeason.data.stats : undefined,
  };
};

const platoonBadge = (batCode?: string, throwCode?: string) => {
  if (!batCode || !throwCode) return null;
  if (batCode === 'S') return { text: 'Switch Hitter', color: COLORS.primary };
  // Facing the opposite hand favors the batter.
  return batCode !== throwCode
    ? { text: 'Platoon Advantage', color: COLORS.success }
    : { text: 'Same-Side Matchup', color: COLORS.warning };
};

const historyBadge = (atBats: number, avg: number, mode: 'batter' | 'pitcher') => {
  if (atBats === 0) return { text: 'No previous matchups', color: COLORS.gray };
  if (atBats < 5) return { text: 'Limited sample size', color: COLORS.warning };
  const favors = avg >= 0.3 ? 'batter' : avg < 0.2 ? 'pitcher' : null;
  if (!favors) return { text: 'Even matchup', color: COLORS.gray };
  return {
    text: favors === 'batter' ? 'Batter has the edge' : 'Pitcher has the edge',
    color: favors === mode ? COLORS.success : COLORS.danger,
  };
};

const PlayerBox: React.FC<{ player: { id: number; fullName: string }; role: string; detail?: string }> = ({
  player,
  role,
  detail,
}) => (
  <View style={styles.playerBox}>
    <View style={styles.headshotContainer}>
      <Image source={{ uri: getHeadshotUrl(player.id) }} style={styles.headshot} resizeMode="cover" />
    </View>
    <Text style={styles.playerLabel}>{role}</Text>
    <Text style={styles.playerName}>{player.fullName}</Text>
    {detail && <Text style={styles.playerDetail}>{detail}</Text>}
  </View>
);

const StatGrid: React.FC<{ stats: Array<[label: string, value: string | number]>; valueColor?: string }> = ({
  stats,
  valueColor = COLORS.primary,
}) => (
  <View style={styles.seasonGrid}>
    {stats.map(([label, value]) => (
      <View key={label} style={styles.seasonStat}>
        <Text style={[styles.seasonValue, { color: valueColor }]}>{value}</Text>
        <Text style={styles.seasonLabel}>{label}</Text>
      </View>
    ))}
  </View>
);

export const MatchupDetailScreen: React.FC<MatchupDetailScreenProps> = ({ navigation, route }) => {
  const { batterId, pitcherId, mode } = route.params;
  const [matchup, setMatchup] = useState<Awaited<ReturnType<typeof loadMatchup>> | null>(null);
  const goBack = () => navigation.goBack();

  useEffect(() => {
    let cancelled = false;
    setMatchup(null);
    loadMatchup(batterId, pitcherId).then((result) => {
      if (!cancelled) setMatchup(result);
    });
    return () => {
      cancelled = true;
    };
  }, [batterId, pitcherId]);

  if (!matchup) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenHeader onBack={goBack}>
          <Text style={styles.loadingHeaderText}>Loading matchup...</Text>
        </ScreenHeader>
        <SkeletonStatsTable />
        <SkeletonStatsTable />
      </SafeAreaView>
    );
  }

  if (!matchup.success) {
    return (
      <SafeAreaView style={styles.container}>
        <ScreenHeader onBack={goBack} />
        <View style={styles.errorContainer} accessibilityRole="alert">
          <Text style={styles.errorIcon}>!</Text>
          <Text style={styles.errorText}>{matchup.error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={goBack}>
            <Text style={styles.retryBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const { batter, pitcher, stats, seasonStats, pitcherSeason } = matchup;
  const batCode = batter.batSide?.code;
  const throwCode = pitcher.pitchHand?.code;
  const badges = [platoonBadge(batCode, throwCode), historyBadge(stats.atBats, parseFloat(stats.avg), mode)];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        <ScreenHeader onBack={goBack}>
          <View style={styles.vsContainer}>
            <PlayerBox player={batter} role="BATTER" detail={batCode && (batCode === 'S' ? 'Switch' : `Bats ${batCode}`)} />
            <View style={styles.vsCircle}>
              <Text style={styles.vsText}>VS</Text>
            </View>
            <PlayerBox player={pitcher} role="PITCHER" detail={throwCode && `Throws ${throwCode}`} />
          </View>
          <View style={styles.badgeRow}>
            {badges.map(
              (badge) =>
                badge && (
                  <View key={badge.text} style={[styles.badge, { backgroundColor: badge.color }]}>
                    <Text style={styles.badgeText}>{badge.text}</Text>
                  </View>
                )
            )}
          </View>
        </ScreenHeader>

        <AnimatedCard delay={0}>
          <StatsTable stats={stats} title="Career Head-to-Head" />
        </AnimatedCard>

        <AnimatedCard delay={50}>
          <RecentFormCard
            batterName={batter.fullName}
            pitcherName={pitcher.fullName}
            batterForm={matchup.batterForm}
            pitcherForm={matchup.pitcherForm}
            batterSeason={seasonStats}
            pitcherSeason={pitcherSeason}
          />
        </AnimatedCard>

        <AnimatedCard delay={75}>
          <BatterSplitsCard splits={matchup.splits} batterName={batter.fullName} pitcherHand={throwCode} />
        </AnimatedCard>

        {seasonStats && (
          <AnimatedCard delay={100}>
            <DataCard title={`${batter.fullName} — Season`}>
              <StatGrid
                stats={[
                  ['AVG', seasonStats.avg],
                  ['HR', seasonStats.homeRuns],
                  ['RBI', seasonStats.rbi],
                  ['OPS', seasonStats.ops],
                  ['H', seasonStats.hits],
                  ['GP', seasonStats.gamesPlayed],
                ]}
              />
            </DataCard>
          </AnimatedCard>
        )}

        {pitcherSeason && (
          <AnimatedCard delay={110}>
            <DataCard title={`${pitcher.fullName} — Season`}>
              <StatGrid
                valueColor={COLORS.secondary}
                stats={[
                  ['ERA', pitcherSeason.era],
                  ['WHIP', pitcherSeason.whip],
                  ['K', pitcherSeason.strikeouts],
                  ['BB', pitcherSeason.walks],
                  ['IP', pitcherSeason.inningsPitched],
                  ['W–L', `${pitcherSeason.wins ?? '—'}–${pitcherSeason.losses ?? '—'}`],
                ]}
              />
            </DataCard>
          </AnimatedCard>
        )}

        {stats.atBats > 0 && (
          <AnimatedCard delay={200}>
            <DataCard title="Performance Breakdown">
              <StatBar stat="AVG" value={stats.avg} maxValue={0.5} />
              <StatBar stat="OBP" value={stats.obp} maxValue={0.6} />
              <StatBar stat="SLG" value={stats.slg} maxValue={0.8} />
              <StatBar stat="OPS" value={stats.ops} maxValue={1.2} />
            </DataCard>
          </AnimatedCard>
        )}

        <AnimatedCard delay={300}>
          <PitchArsenalCard matchups={matchup.arsenal} batterName={batter.fullName} pitcherName={pitcher.fullName} />
        </AnimatedCard>

        {stats.atBats > 0 && (
          <AnimatedCard delay={350}>
            <DataCard title="Quick Analysis">
              <View style={styles.analysisGrid}>
                {[
                  ['K Rate', `${percent(stats.strikeouts, stats.atBats).toFixed(0)}%`],
                  ['BB Rate', `${percent(stats.walks, stats.atBats + stats.walks).toFixed(0)}%`],
                  ['HR Rate', `${percent(stats.homeRuns, stats.atBats).toFixed(1)}%`],
                  ['Singles', stats.hits - stats.doubles - stats.triples - stats.homeRuns],
                ].map(([label, value]) => (
                  <View key={label} style={styles.analysisItem}>
                    <Text style={styles.analysisValue}>{value}</Text>
                    <Text style={styles.analysisLabel}>{label}</Text>
                  </View>
                ))}
              </View>
            </DataCard>
          </AnimatedCard>
        )}

        <AnimatedCard delay={450}>
          <StrikeZoneChart zones={matchup.zones} batterName={batter.fullName} />
        </AnimatedCard>

        <AnimatedCard delay={500}>
          <SprayChartCard data={matchup.spray} batterName={batter.fullName} />
        </AnimatedCard>

        {stats.atBats === 0 && (
          <AnimatedCard delay={200}>
            <View style={styles.noDataContainer}>
              <Text style={styles.noDataTitle}>No Previous Matchups</Text>
              <Text style={styles.noDataText}>
                These players haven't faced each other in recorded MLB history.
                This could mean it's the first time they'll meet.
              </Text>
            </View>
          </AnimatedCard>
        )}

        <TouchableOpacity
          style={styles.backButton}
          onPress={goBack}
          activeOpacity={0.8}
        >
          <Text style={styles.backButtonText}>{'< Select Another Matchup'}</Text>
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
  loadingHeaderText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: SPACING.md,
  },
  vsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  playerBox: {
    flex: 1,
    alignItems: 'center',
  },
  headshotContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    marginBottom: SPACING.sm,
    backgroundColor: COLORS.primaryLight,
  },
  headshot: {
    width: 64,
    height: 64,
  },
  playerLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.secondaryLight,
    letterSpacing: 2,
    marginBottom: SPACING.xs,
    fontWeight: '700',
  },
  playerName: {
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    color: COLORS.white,
    textAlign: 'center',
  },
  playerDetail: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.lightGray,
    marginTop: SPACING.xs,
  },
  vsCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.secondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: SPACING.sm,
    ...SHADOW.md,
  },
  vsText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: FONT_SIZE.md,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
    flexWrap: 'wrap',
  },
  badge: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADIUS.full,
  },
  badgeText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: FONT_SIZE.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  seasonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  seasonStat: {
    width: '30%',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  seasonValue: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '800',
  },
  seasonLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    marginTop: SPACING.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  analysisGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  analysisItem: {
    alignItems: 'center',
    width: '25%',
    marginBottom: SPACING.sm,
  },
  analysisValue: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '800',
    color: COLORS.primary,
  },
  analysisLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    marginTop: SPACING.xs,
    fontWeight: '600',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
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
  retryBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
    marginTop: SPACING.sm,
  },
  retryBtnText: {
    color: COLORS.white,
    fontWeight: '600',
    fontSize: FONT_SIZE.base,
  },
  noDataContainer: {
    backgroundColor: COLORS.white,
    margin: SPACING.md,
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    ...SHADOW.sm,
  },
  noDataTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  noDataText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  backButton: {
    backgroundColor: COLORS.primary,
    margin: SPACING.md,
    marginTop: SPACING.sm,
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
});
