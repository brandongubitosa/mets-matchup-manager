import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { UmpireStats } from '../services/mlbApi';
import { COLORS, SPACING, FONT_SIZE } from '../constants';
import { DataCard, Verdict } from './DataCard';

interface UmpireCardProps {
  stats: UmpireStats | null;
  loading: boolean;
}

const RATING_CONFIG = {
  accurate: { color: '#1D4ED8', bg: '#EFF6FF', label: 'Accurate', detail: 'gets more calls right than most' },
  average:  { color: '#374151', bg: '#F9FAFB', label: 'Average', detail: 'about league average' },
  erratic:  { color: '#B45309', bg: '#FFFBEB', label: 'Erratic', detail: 'misses more calls than most' },
};

const StatRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  color: string;
  display: string;
}> = ({ label, value, min, max, color, display }) => {
  const pct = Math.round(Math.max(0, Math.min(1, (value - min) / (max - min))) * 100);
  return (
    <View style={styles.statRow}>
      <Text style={styles.statLabel}>{label}</Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
      <Text style={styles.statValue}>{display}</Text>
    </View>
  );
};

const UmpireReport: React.FC<{ stats: UmpireStats }> = ({ stats }) => {
  const { color, bg, label, detail } = RATING_CONFIG[stats.accuracyRating];
  const accuracy = `${stats.accuracyPct.toFixed(1)}%`;
  const consistency = `${stats.consistencyPct.toFixed(1)}%`;
  return (
    <>
      <View style={styles.nameRow}>
        <Text style={styles.umpireName}>{stats.name}</Text>
        <Text style={styles.gamesText}>{stats.games} career games called</Text>
      </View>
      <View style={styles.statsSection}>
        <StatRow label="Accuracy" value={stats.accuracyPct} min={88} max={100} color="#10B981" display={accuracy} />
        <StatRow label="Consistency" value={stats.consistencyPct} min={88} max={100} color="#3B82F6" display={consistency} />
        <StatRow label="Run Impact" value={stats.runImpact} min={0.8} max={2} color="#F59E0B" display={stats.runImpact.toFixed(2)} />
      </View>
      <Verdict color={color} background={bg} label={label} detail={`${accuracy} accuracy, ${detail}`} />
      <Text style={styles.footnote}>Run Impact = avg runs affected per game · Source: Umpire Scorecards</Text>
    </>
  );
};

export const UmpireCard: React.FC<UmpireCardProps> = ({ stats, loading }) => (
  <DataCard
    title="Home Plate Umpire"
    loading={loading && 'Looking up umpire...'}
    empty={!stats && 'Umpire assignment unavailable — typically posted a few hours before first pitch'}
  >
    {stats && <UmpireReport stats={stats} />}
  </DataCard>
);

const styles = StyleSheet.create({
  nameRow: {
    marginBottom: SPACING.md,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  umpireName: {
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  gamesText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  statsSection: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    width: 80,
    fontWeight: '600',
  },
  statValue: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textPrimary,
    width: 42,
    textAlign: 'right',
  },
  track: {
    height: 5,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
    flex: 1,
  },
  fill: {
    height: 5,
    borderRadius: 3,
  },
  footnote: {
    marginTop: SPACING.sm,
    fontSize: 9,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
});
