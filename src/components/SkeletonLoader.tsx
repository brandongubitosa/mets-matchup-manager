import React, { useEffect, useRef } from 'react';
import { View, Animated, DimensionValue, StyleSheet, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants';

interface SkeletonProps {
  width: DimensionValue;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

const SkeletonBlock: React.FC<SkeletonProps> = ({
  width,
  height,
  borderRadius = RADIUS.sm,
  style,
}) => {
  const shimmerAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [shimmerAnim]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: COLORS.lightGray,
          opacity: shimmerAnim,
        },
        style,
      ]}
    />
  );
};

const SkeletonPlayerCard: React.FC = () => {
  return (
    <View style={styles.playerCard}>
      <SkeletonBlock width={50} height={50} borderRadius={25} />
      <View style={styles.playerCardInfo}>
        <SkeletonBlock width={140} height={16} />
        <SkeletonBlock width={60} height={12} style={{ marginTop: 6 }} />
      </View>
      <SkeletonBlock width={60} height={24} borderRadius={4} />
    </View>
  );
};

export const SkeletonPlayerList: React.FC<{ count: number }> = ({ count }) => {
  return (
    <View>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonPlayerCard key={i} />
      ))}
    </View>
  );
};

export const SkeletonStatsTable: React.FC = () => {
  return (
    <View style={styles.statsTable}>
      <SkeletonBlock width={120} height={14} style={{ marginBottom: 12 }} />
      {[0, 12].map((marginTop) => (
        <View key={marginTop} style={[styles.statsRow, { marginTop }]}>
          {Array.from({ length: 5 }).map((_, i) => (
            <View key={i} style={styles.statsCell}>
              <SkeletonBlock width={30} height={10} />
              <SkeletonBlock width={36} height={20} style={{ marginTop: 4 }} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
};

const SkeletonTeam: React.FC = () => (
  <View style={styles.statsCell}>
    <SkeletonBlock width={50} height={50} borderRadius={25} />
    <SkeletonBlock width={40} height={16} style={{ marginTop: 8 }} />
  </View>
);

export const SkeletonGameCard: React.FC = () => (
  <View style={styles.gameCard}>
    <View style={styles.gameCardHeader}>
      <SkeletonBlock width={100} height={14} />
      <SkeletonBlock width={60} height={14} />
    </View>
    <View style={styles.gameCardBody}>
      <SkeletonTeam />
      <SkeletonBlock width={24} height={16} />
      <SkeletonTeam />
    </View>
  </View>
);

const styles = StyleSheet.create({
  playerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    padding: SPACING.md,
    marginVertical: SPACING.xs,
    marginHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
  },
  playerCardInfo: {
    flex: 1,
    marginLeft: SPACING.md,
  },
  statsTable: {
    backgroundColor: COLORS.white,
    padding: SPACING.md,
    marginVertical: SPACING.sm,
    marginHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statsCell: {
    alignItems: 'center',
  },
  gameCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.md,
    overflow: 'hidden',
  },
  gameCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.lightGray,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  gameCardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    padding: SPACING.lg,
  },
});
