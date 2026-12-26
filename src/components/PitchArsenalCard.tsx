import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { PitchArsenalMatchup } from '../types';
import { COLORS, SPACING, RADIUS, FONT_SIZE } from '../constants';
import { DataCard, Legend } from './DataCard';

interface PitchArsenalCardProps {
  matchups: PitchArsenalMatchup[];
  batterName: string;
  pitcherName: string;
}

/** How the batter hits a pitch: text color and row tint. */
const batterColors = (avg: string): { text: string; tint: string } => {
  const n = parseFloat(avg);
  if (!(n > 0)) return { text: COLORS.textMuted, tint: 'transparent' };
  if (n >= 0.31) return { text: COLORS.danger, tint: COLORS.dangerLight };
  if (n >= 0.26) return { text: COLORS.warning, tint: COLORS.warningLight };
  return { text: COLORS.success, tint: COLORS.successLight };
};

export const PitchArsenalCard: React.FC<PitchArsenalCardProps> = ({ matchups, batterName, pitcherName }) => (
  <DataCard
    title="Pitch Arsenal Breakdown"
    subtitle={`${pitcherName}'s pitches · ${batterName}'s numbers vs each`}
    empty={matchups.length === 0 && 'Arsenal data unavailable for this season'}
  >
    <View style={styles.headerRow}>
      <Text style={[styles.headerCell, styles.pitchCol, styles.pitchHeader]}>PITCH</Text>
      <Text style={[styles.headerCell, styles.usageCol]}>USAGE</Text>
      <Text style={[styles.headerCell, styles.veloCol]}>VELO</Text>
      <Text style={[styles.headerCell, styles.avgCol]}>AVG</Text>
      <Text style={[styles.headerCell, styles.whiffCol]}>WHIFF%</Text>
    </View>

    {matchups.map(({ pitcher, batterStats }) => {
      const usagePct = Math.round(pitcher.usagePct * 100);
      const batter = batterStats && batterStats.atBats > 0 ? batterStats : null;
      const colors = batterColors(batter?.avg ?? '');

      return (
        <View key={pitcher.pitchCode} style={[styles.row, { backgroundColor: colors.tint }]}>
          <View style={styles.pitchCol}>
            <Text style={styles.pitchCode}>{pitcher.pitchCode}</Text>
            <Text style={styles.pitchName} numberOfLines={1}>
              {pitcher.pitchName}
            </Text>
          </View>
          <View style={styles.usageCol}>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${usagePct}%` }]} />
            </View>
            <Text style={styles.usagePct}>{usagePct}%</Text>
          </View>
          <View style={styles.veloCol}>
            <Text style={styles.veloText}>{pitcher.avgVelocity > 0 ? pitcher.avgVelocity.toFixed(1) : '—'}</Text>
          </View>
          <View style={styles.avgCol}>
            <Text style={batter ? [styles.statValue, { color: colors.text }] : styles.noSample}>{batter?.avg ?? '—'}</Text>
          </View>
          <View style={styles.whiffCol}>
            <Text style={batter ? styles.statValue : styles.noSample}>{batter?.whiffRate ?? '—'}</Text>
          </View>
        </View>
      );
    })}

    {matchups.every((m) => !m.batterStats) && (
      <Text style={styles.noDataText}>No pitch-by-pitch data available for {batterName}</Text>
    )}

    <Legend
      items={[
        { color: COLORS.success, label: 'Struggles (<.260)' },
        { color: COLORS.warning, label: 'Neutral' },
        { color: COLORS.danger, label: 'Hits well (>.310)' },
      ]}
      style={styles.legend}
    />
  </DataCard>
);

const COL_WIDTHS = {
  usage: 90,
  velo: 50,
  avg: 46,
  whiff: 52,
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
    paddingHorizontal: SPACING.xs,
    paddingBottom: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  headerCell: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.xs,
    marginVertical: 1,
  },
  pitchCol: {
    flex: 1,
  },
  usageCol: {
    width: COL_WIDTHS.usage,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  veloCol: {
    width: COL_WIDTHS.velo,
    alignItems: 'center',
  },
  avgCol: {
    width: COL_WIDTHS.avg,
    alignItems: 'center',
  },
  whiffCol: {
    width: COL_WIDTHS.whiff,
    alignItems: 'center',
  },
  pitchHeader: {
    textAlign: 'left',
  },
  pitchCode: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.5,
  },
  pitchName: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  barTrack: {
    flex: 1,
    height: 6,
    backgroundColor: COLORS.lightGray,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: 6,
    backgroundColor: '#3B82F6',
    borderRadius: 3,
  },
  usagePct: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    width: 28,
    textAlign: 'right',
  },
  veloText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  statValue: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  noSample: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
  },
  legend: {
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.lightGray,
  },
  noDataText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});
