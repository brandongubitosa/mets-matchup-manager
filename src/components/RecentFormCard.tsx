import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { RecentBatterStats, RecentPitcherStats, MatchupStats, PitcherSeasonStats } from '../types';
import { parseIPtoDecimal } from '../services/mlbApi';
import { COLORS, SPACING, RADIUS, FONT_SIZE } from '../constants';
import { DataCard } from './DataCard';

interface RecentFormCardProps {
  batterName: string;
  pitcherName: string;
  batterForm: { l7: RecentBatterStats; l15: RecentBatterStats; l30: RecentBatterStats } | null;
  pitcherForm: { l3: RecentPitcherStats; l5: RecentPitcherStats; l10: RecentPitcherStats } | null;
  batterSeason?: MatchupStats;
  pitcherSeason?: PitcherSeasonStats;
}

type BatterPeriod = 'l7' | 'l15' | 'l30';
type PitcherPeriod = 'l3' | 'l5' | 'l10';
type Mode = 'batter' | 'pitcher';

type Stat = { label: string; value: string | number; trend?: Trend };
type Trend = { arrow: string; color: string } | null;

/** Recent value against the season's; within 5% counts as steady. */
const trend = (recent: string, season: string | undefined, lowerIsBetter = false): Trend => {
  const now = parseFloat(recent);
  const usual = parseFloat(season ?? '');
  if (!usual || Number.isNaN(now)) return null;
  const change = (now - usual) / usual;
  if (Math.abs(change) < 0.05) return { arrow: '→', color: COLORS.textMuted };
  return change > 0 !== lowerIsBetter
    ? { arrow: '↑', color: COLORS.success }
    : { arrow: '↓', color: COLORS.danger };
};

const batterView = (stats: RecentBatterStats, season?: MatchupStats) => {
  const perAtBat = (n: number) => (stats.atBats > 0 ? `${((n / stats.atBats) * 100).toFixed(0)}%` : '—');
  return {
    summary: `${stats.games} games · ${stats.hits}-for-${stats.atBats}`,
    main: (['avg', 'ops', 'obp', 'slg'] as const).map(
      (key): Stat => ({ label: key.toUpperCase(), value: stats[key], trend: trend(stats[key], season?.[key]) })
    ),
    secondary: [
      { label: 'HR', value: stats.homeRuns },
      { label: 'RBI', value: stats.rbi },
      { label: 'K%', value: perAtBat(stats.strikeouts) },
      { label: 'BB%', value: perAtBat(stats.walks) },
    ] as Stat[],
  };
};

const pitcherView = (stats: RecentPitcherStats, season?: PitcherSeasonStats) => {
  const innings = parseIPtoDecimal(stats.inningsPitched);
  const per9 = (n: number) => (innings > 0 ? ((n / innings) * 9).toFixed(1) : '—');
  return {
    summary: `${stats.games} games · ${stats.inningsPitched} IP`,
    main: [
      { label: 'ERA', value: stats.era, trend: trend(stats.era, season?.era, true) },
      { label: 'WHIP', value: stats.whip, trend: trend(stats.whip, season?.whip, true) },
      { label: 'K/9', value: per9(stats.strikeouts) },
      { label: 'BB/9', value: per9(stats.walks) },
    ] as Stat[],
    secondary: [
      { label: 'K', value: stats.strikeouts },
      { label: 'BB', value: stats.walks },
      { label: 'H', value: stats.hits },
      { label: 'ER', value: stats.earnedRuns },
    ] as Stat[],
  };
};

export const RecentFormCard: React.FC<RecentFormCardProps> = ({
  batterName,
  pitcherName,
  batterForm,
  pitcherForm,
  batterSeason,
  pitcherSeason,
}) => {
  const [mode, setMode] = useState<Mode>('batter');
  const [batterPeriod, setBatterPeriod] = useState<BatterPeriod>('l15');
  const [pitcherPeriod, setPitcherPeriod] = useState<PitcherPeriod>('l5');

  const renderPeriods = <T extends string>(periods: readonly T[], current: T, onSelect: (period: T) => void) =>
    periods.map((period) => (
      <TouchableOpacity
        key={period}
        style={[styles.periodBtn, current === period && styles.periodBtnActive]}
        onPress={() => onSelect(period)}
      >
        <Text style={[styles.periodBtnText, current === period && styles.periodBtnTextActive]}>
          {period.toUpperCase()}
        </Text>
      </TouchableOpacity>
    ));

  const view =
    mode === 'batter'
      ? batterForm && batterView(batterForm[batterPeriod], batterSeason)
      : pitcherForm && pitcherView(pitcherForm[pitcherPeriod], pitcherSeason);

  return (
    <DataCard
      title="Recent Form"
      subtitle="Arrows compare to full season · tap period to adjust window"
      empty={!batterForm && !pitcherForm && 'Game log data unavailable for this season'}
    >
      <View style={styles.modeTabs}>
        {([['batter', batterName], ['pitcher', pitcherName]] as const).map(([m, name]) => (
          <TouchableOpacity key={m} style={[styles.modeTab, mode === m && styles.modeTabActive]} onPress={() => setMode(m)}>
            <Text style={[styles.modeTabText, mode === m && styles.modeTabTextActive]}>{name.split(' ').pop()}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.periodRow}>
        {mode === 'batter'
          ? renderPeriods(['l7', 'l15', 'l30'], batterPeriod, setBatterPeriod)
          : renderPeriods(['l3', 'l5', 'l10'], pitcherPeriod, setPitcherPeriod)}
      </View>

      {view ? (
        <>
          <Text style={styles.gamesLabel}>{view.summary}</Text>
          <View style={styles.statGrid}>
            {view.main.map((stat) => (
              <View key={stat.label} style={styles.statBox}>
                <View style={styles.statValueRow}>
                  <Text style={styles.statValue}>{stat.value}</Text>
                  {stat.trend && <Text style={[styles.trendArrow, { color: stat.trend.color }]}>{stat.trend.arrow}</Text>}
                </View>
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.secondaryGrid}>
            {view.secondary.map((stat) => (
              <View key={stat.label} style={styles.secondaryStat}>
                <Text style={styles.secondaryValue}>{stat.value}</Text>
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.noDataText}>No {mode === 'batter' ? 'batting' : 'pitching'} game log available</Text>
      )}
    </DataCard>
  );
};

const styles = StyleSheet.create({
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: 3,
    marginBottom: SPACING.sm,
  },
  modeTab: {
    flex: 1,
    paddingVertical: SPACING.xs + 2,
    alignItems: 'center',
    borderRadius: RADIUS.sm,
  },
  modeTabActive: {
    backgroundColor: COLORS.primary,
  },
  modeTabText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  modeTabTextActive: {
    color: COLORS.white,
  },
  periodRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  periodBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.lightGray,
  },
  periodBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  periodBtnText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  periodBtnTextActive: {
    color: COLORS.white,
  },
  gamesLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    marginBottom: SPACING.sm,
  },
  statBox: {
    width: '25%',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  statValue: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '800',
    color: COLORS.primary,
  },
  trendArrow: {
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    marginTop: 2,
  },
  statLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '600',
  },
  secondaryGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: COLORS.lightGray,
    paddingTop: SPACING.sm,
    marginTop: SPACING.xs,
  },
  secondaryStat: {
    alignItems: 'center',
  },
  secondaryValue: {
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  noDataText: {
    paddingVertical: SPACING.lg,
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});
