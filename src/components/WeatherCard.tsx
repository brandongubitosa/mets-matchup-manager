import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { GameWeather } from '../services/mlbApi';
import { COLORS, SPACING, RADIUS, FONT_SIZE } from '../constants';
import { DataCard, Verdict } from './DataCard';

interface WeatherCardProps {
  weather: GameWeather | null;
  loading: boolean;
}

const IMPACT_CONFIG = {
  'pitcher-friendly': { color: '#1D4ED8', bg: '#EFF6FF', label: 'Pitcher Friendly' },
  'hitter-friendly':  { color: '#B45309', bg: '#FFFBEB', label: 'Hitter Friendly' },
  'rain-risk':        { color: '#6B21A8', bg: '#FAF5FF', label: 'Rain Risk' },
  'neutral':          { color: '#374151', bg: '#F9FAFB', label: 'Neutral' },
};

const StatCell: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <View style={styles.statCell}>
    {children}
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const Forecast: React.FC<{ weather: GameWeather }> = ({ weather }) => {
  const { tempF, windSpeedMph, windDirectionDeg, windDirectionLabel, precipProbability, impact, impactDetail } = weather;
  const windy = windSpeedMph > 0;
  const { color, bg, label } = IMPACT_CONFIG[impact];
  return (
    <>
      <View style={styles.statsRow}>
        <StatCell label="TEMP">
          <Text style={styles.statValue}>{tempF}°F</Text>
        </StatCell>
        <View style={styles.statDivider} />
        <StatCell label={windy ? `WIND (${windDirectionLabel})` : 'WIND'}>
          <View style={styles.windRow}>
            {windy && <Text style={[styles.windArrow, { transform: [{ rotate: `${windDirectionDeg}deg` }] }]}>↑</Text>}
            <Text style={styles.statValue}>{windy ? `${windSpeedMph} mph` : 'Calm'}</Text>
          </View>
        </StatCell>
        <View style={styles.statDivider} />
        <StatCell label="RAIN">
          <Text style={[styles.statValue, precipProbability >= 40 && styles.rainLikely]}>{precipProbability}%</Text>
        </StatCell>
      </View>
      <Verdict color={color} background={bg} label={label} detail={impactDetail} />
    </>
  );
};

export const WeatherCard: React.FC<WeatherCardProps> = ({ weather, loading }) => (
  <DataCard
    title="Game Day Weather"
    subtitle={loading ? undefined : weather?.parkName}
    loading={loading && 'Fetching forecast...'}
    empty={!weather && 'Weather data unavailable'}
  >
    {weather?.isDome ? (
      <View style={styles.domeRow}>
        <Text style={styles.domeText}>Indoor stadium — controlled environment</Text>
      </View>
    ) : (
      weather && <Forecast weather={weather} />
    )}
  </DataCard>
);

const styles = StyleSheet.create({
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.md,
    marginBottom: SPACING.sm,
  },
  statCell: {
    alignItems: 'center',
    flex: 1,
  },
  statDivider: {
    width: 1,
    height: 36,
    backgroundColor: COLORS.borderLight,
  },
  statValue: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  statLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  rainLikely: {
    color: '#7C3AED',
  },
  windRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  windArrow: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.textSecondary,
  },
  domeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.borderLight,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  domeText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    flex: 1,
  },
});
