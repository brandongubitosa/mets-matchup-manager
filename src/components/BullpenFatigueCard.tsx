import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { BullpenPitcherStatus, TeamBullpenStatus } from '../types';
import { COLORS, SPACING, FONT_SIZE } from '../constants';
import { DataCard, Legend } from './DataCard';
import { surname } from '../utils/format';

interface BullpenFatigueCardProps {
  homeTeam: TeamBullpenStatus | null;
  awayTeam: TeamBullpenStatus | null;
  homeAbbr: string;
  awayAbbr: string;
  loading: boolean;
}

const STATUS_COLOR = {
  unavailable: '#EF5350',
  limited: '#FFA726',
  available: '#66BB6A',
};

const STATUS_LABEL = {
  unavailable: 'Out',
  limited: 'Limited',
  available: 'Available',
};

const formatDaysRest = (daysRest: number): string => {
  if (daysRest === 0) return 'Today';
  if (daysRest === 1) return 'Yesterday';
  return `${daysRest}d rest`;
};

const PitcherRow: React.FC<{ pitcher: BullpenPitcherStatus }> = ({ pitcher }) => {
  const color = STATUS_COLOR[pitcher.status];

  return (
    <View style={styles.pitcherRow}>
      <View style={[styles.statusDot, { backgroundColor: color }]} />
      <Text style={styles.pitcherName} numberOfLines={1}>{surname(pitcher.fullName)}</Text>
      <View style={styles.pitcherRight}>
        <Text style={styles.restText}>{formatDaysRest(pitcher.daysRest)}</Text>
        <Text style={styles.lastOuting}>
          {pitcher.inningsPitched} IP · {pitcher.numberOfPitches}p
        </Text>
      </View>
    </View>
  );
};

const TeamColumn: React.FC<{ team: TeamBullpenStatus | null; abbr: string; label: string }> = ({
  team,
  abbr,
  label,
}) => {
  return (
    <View style={styles.column}>
      <Text style={styles.teamLabel}>{abbr} ({label})</Text>
      {!team ? (
        <Text style={styles.noDataText}>Couldn't load pitching logs</Text>
      ) : team.pitchers.length === 0 ? (
        <Text style={styles.noDataText}>No recent outings</Text>
      ) : (
        team.pitchers.map((p) => <PitcherRow key={p.playerId} pitcher={p} />)
      )}
      {!!team?.restedCount && (
        <Text style={styles.freshCount}>+ {team.restedCount} fully rested</Text>
      )}
      {!!team?.uncheckedCount && (
        <Text style={styles.freshCount}>{team.uncheckedCount} couldn't be checked</Text>
      )}
    </View>
  );
};

export const BullpenFatigueCard: React.FC<BullpenFatigueCardProps> = ({
  homeTeam,
  awayTeam,
  homeAbbr,
  awayAbbr,
  loading,
}) => (
  <DataCard
    title="Pitching availability"
    subtitle="Relief pitcher fatigue — last 7 days"
    loading={loading && 'Loading pitching data...'}
  >
    <Legend
      items={(['available', 'limited', 'unavailable'] as const).map((s) => ({
        color: STATUS_COLOR[s],
        label: STATUS_LABEL[s],
      }))}
      style={styles.legend}
    />
    <View style={styles.teamsRow}>
      <TeamColumn team={awayTeam} abbr={awayAbbr} label="Away" />
      <View style={styles.divider} />
      <TeamColumn team={homeTeam} abbr={homeAbbr} label="Home" />
    </View>
    <Text style={styles.footnote}>Out = pitched within 1 day · Limited = 2 days or heavy load</Text>
  </DataCard>
);

const styles = StyleSheet.create({
  legend: {
    justifyContent: 'flex-start',
    gap: SPACING.md,
    marginTop: 0,
    marginBottom: SPACING.md,
  },
  teamsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  column: {
    flex: 1,
  },
  teamLabel: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: SPACING.sm,
  },
  divider: {
    width: 1,
    backgroundColor: COLORS.borderLight,
    marginHorizontal: SPACING.xs,
  },
  pitcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  pitcherName: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  pitcherRight: {
    alignItems: 'flex-end',
  },
  restText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  lastOuting: {
    fontSize: 9,
    color: COLORS.textMuted,
  },
  freshCount: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontStyle: 'italic',
    marginTop: SPACING.xs,
  },
  noDataText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  footnote: {
    fontSize: 9,
    color: COLORS.textMuted,
    marginTop: SPACING.sm,
    textAlign: 'center',
  },
});
