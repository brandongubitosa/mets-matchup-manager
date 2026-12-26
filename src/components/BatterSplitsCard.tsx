import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { BatterSplitEntry } from '../types';
import { COLORS, SPACING, RADIUS, FONT_SIZE } from '../constants';
import { DataCard, Legend } from './DataCard';

interface BatterSplitsCardProps {
  splits: BatterSplitEntry[];
  batterName: string;
  pitcherHand?: string; // 'R' | 'L': highlights the row for this matchup
}

const SPLIT_LABELS: Record<string, string> = {
  h: 'Home',
  a: 'Away',
  vl: 'vs Left',
  vr: 'vs Right',
};

const TIER = { elite: '#C62828', good: '#EF6C00', average: COLORS.success, below: COLORS.textSecondary };

const tierColor = (value: string, elite: number, good: number, average: number): string => {
  const n = parseFloat(value);
  if (isNaN(n)) return COLORS.textPrimary;
  return n >= elite ? TIER.elite : n >= good ? TIER.good : n >= average ? TIER.average : TIER.below;
};

export const BatterSplitsCard: React.FC<BatterSplitsCardProps> = ({ splits, batterName, pitcherHand }) => {
  const highlightCode = pitcherHand === 'R' ? 'vr' : pitcherHand === 'L' ? 'vl' : null;

  return (
    <DataCard
      title="Batter Splits"
      subtitle={`${batterName} — ${new Date().getFullYear()} season${pitcherHand ? `  ·  Facing ${pitcherHand}HP` : ''}`}
      empty={splits.length === 0 && 'Split data unavailable for this season'}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.headerCell, styles.splitCol]}>SPLIT</Text>
        {['AVG', 'OBP', 'SLG', 'OPS'].map((label) => (
          <Text key={label} style={[styles.headerCell, styles.statCol]}>{label}</Text>
        ))}
        <Text style={[styles.headerCell, styles.abCol]}>AB</Text>
      </View>
      <View style={styles.divider} />

      {splits.map((split) => {
        const isHighlighted = split.code === highlightCode;
        return (
          <View key={split.code} style={[styles.row, isHighlighted && styles.rowHighlighted]}>
            <View style={styles.splitCol}>
              {isHighlighted && (
                <View style={styles.matchupBadge}>
                  <Text style={styles.matchupBadgeText}>THIS MATCHUP</Text>
                </View>
              )}
              <Text style={[styles.splitLabel, isHighlighted && styles.splitLabelHighlighted]}>
                {SPLIT_LABELS[split.code] ?? split.description}
              </Text>
            </View>
            <Text style={[styles.statCol, styles.statValue, { color: tierColor(split.avg, 0.3, 0.26, 0.23) }]}>
              {split.avg}
            </Text>
            <Text style={[styles.statCol, styles.statValue]}>{split.obp}</Text>
            <Text style={[styles.statCol, styles.statValue]}>{split.slg}</Text>
            <Text style={[styles.statCol, styles.statValue, styles.opsValue, { color: tierColor(split.ops, 0.9, 0.8, 0.7) }]}>
              {split.ops}
            </Text>
            <Text style={[styles.abCol, styles.abValue]}>{split.atBats}</Text>
          </View>
        );
      })}

      {highlightCode && (
        <View style={styles.legendRow}>
          <View style={styles.highlightSwatch} />
          <Text style={styles.legendText}>Highlighted row = relevant split for this matchup</Text>
        </View>
      )}
      <Legend
        items={[
          { color: TIER.elite, label: 'Elite' },
          { color: TIER.good, label: 'Good' },
          { color: TIER.average, label: 'Average' },
          { color: TIER.below, label: 'Below avg' },
        ]}
        style={styles.colorKey}
      />
    </DataCard>
  );
};

const COL = {
  split: 96,
  stat: 46,
  ab: 36,
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: SPACING.xs,
  },
  headerCell: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.lightGray,
    marginBottom: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.xs,
    marginVertical: 1,
  },
  rowHighlighted: {
    backgroundColor: `${COLORS.primary}0D`,
    borderWidth: 1,
    borderColor: `${COLORS.primary}30`,
  },
  splitCol: {
    width: COL.split,
  },
  statCol: {
    width: COL.stat,
    textAlign: 'center',
  },
  abCol: {
    width: COL.ab,
    textAlign: 'center',
  },
  matchupBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 1,
    borderRadius: RADIUS.sm,
    alignSelf: 'flex-start',
    marginBottom: 2,
  },
  matchupBadgeText: {
    color: COLORS.white,
    fontSize: 7,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  splitLabel: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  splitLabelHighlighted: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  statValue: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  opsValue: {
    fontWeight: '800',
  },
  abValue: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    fontWeight: '500',
    textAlign: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.lightGray,
  },
  highlightSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    backgroundColor: `${COLORS.primary}0D`,
    borderWidth: 1,
    borderColor: `${COLORS.primary}30`,
  },
  legendText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    flex: 1,
  },
  colorKey: {
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
});
