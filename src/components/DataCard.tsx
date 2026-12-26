import React from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { COLORS, SPACING, RADIUS, FONT_SIZE, SHADOW } from '../constants';

interface DataCardProps {
  title: string;
  subtitle?: string;
  /** Shown with a spinner in place of the content. */
  loading?: string | false;
  /** Shown in place of the content when there is nothing to show. */
  empty?: string | false;
  children?: React.ReactNode;
}

/** White card with a title, used for every block of stats. */
export const DataCard: React.FC<DataCardProps> = ({ title, subtitle, loading, empty, children }) => (
  <View style={styles.card}>
    <Text style={[styles.title, !!subtitle && styles.titleWithSubtitle]}>{title}</Text>
    {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    {loading ? (
      <View style={styles.message}>
        <ActivityIndicator size="small" color={COLORS.primary} />
        <Text style={styles.messageText}>{loading}</Text>
      </View>
    ) : empty ? (
      <View style={styles.message}>
        <Text style={styles.messageText}>{empty}</Text>
      </View>
    ) : (
      children
    )}
  </View>
);

export const Legend: React.FC<{
  items: Array<{ color: string; label: string }>;
  style?: StyleProp<ViewStyle>;
}> = ({ items, style }) => (
  <View style={[styles.legend, style]}>
    {items.map(({ color, label }) => (
      <View key={label} style={styles.legendItem}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={styles.legendLabel}>{label}</Text>
      </View>
    ))}
  </View>
);

/** Tinted verdict at the bottom of a card. */
export const Verdict: React.FC<{ color: string; background: string; label: string; detail: string }> = ({
  color,
  background,
  label,
  detail,
}) => (
  <View style={[styles.verdict, { backgroundColor: background }]}>
    <Text style={[styles.verdictLabel, { color }]}>{label}</Text>
    <Text style={styles.verdictDetail}>{detail}</Text>
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    margin: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    ...SHADOW.md,
  },
  title: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: SPACING.md,
  },
  titleWithSubtitle: {
    marginBottom: SPACING.xs,
  },
  subtitle: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    marginBottom: SPACING.md,
  },
  message: {
    alignItems: 'center',
    paddingVertical: SPACING.lg,
    gap: SPACING.sm,
  },
  messageText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
  },
  verdict: {
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  verdictLabel: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  verdictDetail: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
