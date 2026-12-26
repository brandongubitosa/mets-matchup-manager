import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SPACING, RADIUS, FONT_SIZE, SHADOW } from '../constants';
import { lightImpact } from '../utils/haptics';
import { getHeadshotUrl } from '../utils/headshot';
import { Player, RosterPlayer } from '../types';

interface PlayerCardProps {
  player: Player | RosterPlayer;
  onPress: () => void;
  selected?: boolean;
  variant?: 'card' | 'list';
  /** Width of the 'card' variant. */
  width?: number;
}

const CURSOR = Platform.OS === 'web' ? { cursor: 'pointer' as const } : null;

export const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  onPress,
  selected = false,
  variant = 'card',
  width = 170,
}) => {
  const [imageError, setImageError] = useState(false);
  const jerseyNumber = 'jerseyNumber' in player ? player.jerseyNumber : player.primaryNumber;
  const isPitcher = player.position?.type === 'Pitcher';
  const press = () => {
    lightImpact();
    onPress();
  };

  // ─── Baseball Card Variant ────────────────────────────────────────────────
  if (variant === 'card') {
    const cardColors: [string, string] = isPitcher
      ? [COLORS.primaryDark, '#1A4A8A']
      : ['#1A1A2E', COLORS.primary];

    const handedness = player.batSide
      ? player.batSide.code === 'S' ? 'Switch' : `Bats ${player.batSide.code}`
      : player.pitchHand
      ? player.pitchHand.code === 'R' ? 'RHP' : 'LHP'
      : null;

    const photoSize = width * 0.72;
    const photoShape = { width: photoSize, height: photoSize, borderRadius: photoSize / 2 };

    return (
      <TouchableOpacity
        onPress={press}
        activeOpacity={0.85}
        style={[styles.cardWrapper, { width, height: width * 1.35 }, CURSOR]}
        accessibilityRole="button"
        accessibilityLabel={player.fullName}
      >
        <LinearGradient colors={cardColors} style={styles.cardGradient}>
          {/* Top row: jersey + position */}
          <View style={styles.cardTopRow}>
            {jerseyNumber ? (
              <View style={styles.jerseyBadge}>
                <Text style={styles.jerseyText}>#{jerseyNumber}</Text>
              </View>
            ) : <View />}
            {player.position?.abbreviation ? (
              <View style={[styles.positionBadge, isPitcher && styles.positionBadgePitcher]}>
                <Text style={styles.positionBadgeText}>{player.position.abbreviation}</Text>
              </View>
            ) : null}
          </View>

          {/* Headshot */}
          <View style={styles.cardHeadshotContainer}>
            {!imageError ? (
              <Image
                source={{ uri: getHeadshotUrl(player.id) }}
                style={[styles.cardHeadshot, photoShape]}
                onError={() => setImageError(true)}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.cardHeadshotFallback, photoShape]}>
                <Text style={styles.cardHeadshotInitial}>
                  {player.fullName?.charAt(0) ?? '?'}
                </Text>
              </View>
            )}
          </View>

          {/* Bottom gradient overlay with name */}
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.88)']}
            style={styles.cardBottomOverlay}
          >
            <Text style={styles.cardName} numberOfLines={1}>
              {player.firstName ?? player.fullName.split(' ')[0]}
            </Text>
            <Text style={styles.cardLastName} numberOfLines={1}>
              {player.lastName ?? player.fullName.split(' ').slice(1).join(' ')}
            </Text>
            {handedness ? (
              <Text style={styles.cardHandedness}>{handedness}</Text>
            ) : null}
          </LinearGradient>
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  // ─── List Variant (compact horizontal row) ────────────────────────────────
  const accent = isPitcher ? COLORS.primary : COLORS.secondary;

  return (
    <TouchableOpacity
      style={[
        styles.listContainer,
        selected && styles.listSelected,
        { borderLeftColor: accent },
        CURSOR,
      ]}
      onPress={press}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={player.fullName}
      accessibilityState={{ selected }}
    >
      <View style={styles.listPhotoContainer}>
        {!imageError ? (
          <Image
            source={{ uri: getHeadshotUrl(player.id) }}
            style={styles.listHeadshot}
            onError={() => setImageError(true)}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.listFallbackPhoto, { backgroundColor: accent }]}>
            <Text style={styles.listFallbackInitial}>
              {player.fullName?.charAt(0) || '?'}
            </Text>
          </View>
        )}
        {jerseyNumber && (
          <View style={styles.listNumberBadge}>
            <Text style={styles.listNumberText}>{jerseyNumber}</Text>
          </View>
        )}
      </View>
      <View style={styles.listInfo}>
        <Text style={styles.listName} numberOfLines={1}>{player.fullName}</Text>
        <Text style={styles.listPosition}>{player.position?.abbreviation || 'N/A'}</Text>
      </View>
      {player.batSide && (
        <View style={styles.listHandedness}>
          <Text style={styles.listHandednessText}>
            {player.batSide.code === 'S' ? 'SW' : `B:${player.batSide.code}`}
          </Text>
        </View>
      )}
      {player.pitchHand && (
        <View style={[styles.listHandedness, { backgroundColor: `${COLORS.primary}10` }]}>
          <Text style={[styles.listHandednessText, { color: COLORS.primary }]}>
            T:{player.pitchHand.code}
          </Text>
        </View>
      )}
      {selected && (
        <View style={styles.listSelectedBadge}>
          <View style={styles.listSelectedMark} />
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  // ── Baseball Card ──────────────────────────────────────────────────────────
  cardWrapper: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    ...SHADOW.md,
  },
  cardGradient: {
    flex: 1,
    position: 'relative',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: SPACING.sm,
    paddingTop: SPACING.sm,
    zIndex: 2,
  },
  jerseyBadge: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  jerseyText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  positionBadge: {
    backgroundColor: COLORS.secondary,
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  positionBadgePitcher: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  positionBadgeText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
  },
  cardHeadshotContainer: {
    alignItems: 'center',
    marginTop: SPACING.xs,
    flex: 1,
    justifyContent: 'center',
  },
  cardHeadshot: {
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  cardHeadshotFallback: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardHeadshotInitial: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xxxl,
    fontWeight: '700',
  },
  cardBottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: SPACING.sm,
    paddingBottom: SPACING.sm,
    paddingTop: SPACING.lg,
  },
  cardName: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  cardLastName: {
    color: COLORS.white,
    fontSize: FONT_SIZE.base,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  cardHandedness: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 9,
    fontWeight: '600',
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // ── List Variant ───────────────────────────────────────────────────────────
  listContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    padding: SPACING.md,
    marginVertical: SPACING.xs,
    marginHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderLeftWidth: 3,
    ...SHADOW.sm,
  },
  listSelected: {
    borderColor: COLORS.secondary,
    borderWidth: 2,
    borderLeftWidth: 3,
    backgroundColor: `${COLORS.secondary}08`,
  },
  listPhotoContainer: {
    position: 'relative',
    marginRight: SPACING.md,
  },
  listHeadshot: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.lightGray,
  },
  listFallbackPhoto: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listFallbackInitial: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  listNumberBadge: {
    position: 'absolute',
    bottom: -2,
    right: -4,
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.full,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  listNumberText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  listInfo: {
    flex: 1,
  },
  listName: {
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  listPosition: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  listHandedness: {
    backgroundColor: COLORS.borderLight,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
    marginLeft: SPACING.xs,
  },
  listHandednessText: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  listSelectedBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.secondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: SPACING.sm,
  },
  listSelectedMark: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.white,
  },
});
