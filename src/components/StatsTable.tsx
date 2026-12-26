import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { COLORS, SPACING, FONT_SIZE, hittingColor } from '../constants';
import { DataCard } from './DataCard';
import { MatchupStats } from '../types';

interface StatsTableProps {
  stats: MatchupStats;
  title: string;
}

const StatRow: React.FC<{ stats: Array<{ label: string; value: string | number; color?: string }> }> = ({ stats }) => (
  <View style={styles.row}>
    {stats.map(({ label, value, color }) => (
      <View key={label} style={styles.cell}>
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.value, color ? { color } : undefined]}>{value}</Text>
        {color && <View style={[styles.colorDot, { backgroundColor: color }]} />}
      </View>
    ))}
  </View>
);

export const StatsTable: React.FC<StatsTableProps> = ({ stats, title }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      delay: 100,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const rate = (label: 'AVG' | 'OBP' | 'SLG' | 'OPS', value: string) => ({
    label,
    value,
    color: stats.atBats > 0 ? hittingColor(label, parseFloat(value)) : undefined,
  });

  return (
    <Animated.View style={{ opacity: fadeAnim }}>
      <DataCard title={title}>
        <StatRow
          stats={[
            { label: 'AB', value: stats.atBats },
            { label: 'H', value: stats.hits },
            rate('AVG', stats.avg),
            { label: 'HR', value: stats.homeRuns },
            { label: 'RBI', value: stats.rbi },
          ]}
        />
        <View style={styles.divider} />
        <StatRow
          stats={[
            { label: 'BB', value: stats.walks },
            { label: 'K', value: stats.strikeouts },
            rate('OBP', stats.obp),
            rate('SLG', stats.slg),
            rate('OPS', stats.ops),
          ]}
        />
        {stats.gamesPlayed > 0 && (
          <Text style={styles.games}>
            Based on {stats.gamesPlayed} game{stats.gamesPlayed !== 1 ? 's' : ''}
            {stats.plateAppearances ? ` · ${stats.plateAppearances} PA · ${stats.atBats} AB` : ''}
          </Text>
        )}
      </DataCard>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: SPACING.sm,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginHorizontal: SPACING.sm,
  },
  cell: {
    alignItems: 'center',
    minWidth: 50,
  },
  label: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    marginBottom: SPACING.xs,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  value: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  colorDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 4,
  },
  games: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.md,
    fontStyle: 'italic',
  },
});
