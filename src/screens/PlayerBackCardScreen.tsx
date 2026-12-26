import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SPACING, RADIUS, FONT_SIZE, SHADOW, MLB_TEAMS } from '../constants';
import { getHeadshotUrl } from '../utils/headshot';
import {
  Player,
  MatchupMode,
  MatchupRouteParams,
  MatchupStats,
  PitcherSeasonStats,
  PlayerBackCardScreenNavigationProp,
  PlayerBackCardScreenRouteProp,
} from '../types';
import { getBatterSeasonStats, getPitcherSeasonStats } from '../services/mlbApi';
import { usePersistedTeam } from '../hooks';

type Props = {
  navigation: PlayerBackCardScreenNavigationProp;
  route: PlayerBackCardScreenRouteProp;
};

const MATCHUP_ROUTE = { batter: 'BatterMatchup', pitcher: 'PitcherMatchup' } as const;

const StatCell: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <View style={tableStyles.cell}>
    <Text style={tableStyles.cellLabel}>{label}</Text>
    <Text style={tableStyles.cellValue}>{value}</Text>
  </View>
);

const HittingTable: React.FC<{ stats: MatchupStats }> = ({ stats }) => (
  <View style={tableStyles.wrap}>
    <Text style={tableStyles.title}>SEASON — MAJOR LEAGUE HITTING</Text>
    <View style={tableStyles.row}>
      <StatCell label="G" value={stats.gamesPlayed} />
      <StatCell label="AB" value={stats.atBats} />
      <StatCell label="H" value={stats.hits} />
      <StatCell label="HR" value={stats.homeRuns} />
      <StatCell label="RBI" value={stats.rbi} />
    </View>
    <View style={tableStyles.row}>
      <StatCell label="BB" value={stats.walks} />
      <StatCell label="SO" value={stats.strikeouts} />
      <StatCell label="AVG" value={stats.avg} />
      <StatCell label="OBP" value={stats.obp} />
      <StatCell label="OPS" value={stats.ops} />
    </View>
  </View>
);

const PitchingTable: React.FC<{ stats: PitcherSeasonStats }> = ({ stats }) => (
  <View style={tableStyles.wrap}>
    <Text style={tableStyles.title}>SEASON — MAJOR LEAGUE PITCHING</Text>
    <View style={tableStyles.row}>
      <StatCell label="G" value={stats.gamesPlayed ?? '—'} />
      <StatCell label="GS" value={stats.gamesStarted} />
      <StatCell label="IP" value={stats.inningsPitched} />
      <StatCell label="W" value={stats.wins ?? '—'} />
      <StatCell label="L" value={stats.losses ?? '—'} />
    </View>
    <View style={tableStyles.row}>
      <StatCell label="SV" value={stats.saves ?? '—'} />
      <StatCell label="SO" value={stats.strikeouts} />
      <StatCell label="BB" value={stats.walks} />
      <StatCell label="ERA" value={stats.era} />
      <StatCell label="WHIP" value={stats.whip} />
    </View>
  </View>
);

export const PlayerBackCardScreen: React.FC<Props> = ({ navigation, route }) => {
  const { playerId, gameTeams, backToMatchup, backToLiveScores, backToGamePrediction } = route.params;

  const { team: myTeam } = usePersistedTeam();
  const [player, setPlayer] = useState<Player | null>(null);
  const [hitting, setHitting] = useState<MatchupStats | null>(null);
  const [pitching, setPitching] = useState<PitcherSeasonStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const splitRow = useWindowDimensions().width >= 640;

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError(null);
      setImageError(false);
      setHitting(null);
      setPitching(null);

      const pitchRes = await getPitcherSeasonStats(playerId);
      if (cancelled) return;
      const position = pitchRes.success ? pitchRes.data.player.position : undefined;
      const isTwoWay = position?.abbreviation === 'TWP';
      const isPitcher = isTwoWay || position?.type === 'Pitcher';

      if (pitchRes.success && isPitcher) {
        setPlayer(pitchRes.data.player);
        setPitching(pitchRes.data.stats);
      }
      if (!isPitcher || isTwoWay) {
        const hitRes = await getBatterSeasonStats(playerId);
        if (cancelled) return;
        if (hitRes.success) {
          setPlayer(hitRes.data.player);
          setHitting(hitRes.data.stats);
        } else {
          setError(hitRes.error);
        }
      }
      setLoading(false);
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [playerId]);

  const mode: MatchupMode = backToMatchup?.mode ?? (pitching ? 'pitcher' : 'batter');
  const opponent = gameTeams?.some((t) => t.id === myTeam.id)
    ? gameTeams.find((t) => t.id !== myTeam.id)
    : undefined;

  const actions: Array<{ label: string; onPress: () => void }> = [];
  if (opponent) {
    actions.push({
      label: `${myTeam.abbreviation} ${mode}s vs. ${MLB_TEAMS[opponent.id]?.abbreviation ?? opponent.name}`,
      onPress: () =>
        navigation.navigate(MATCHUP_ROUTE[mode], {
          teamId: myTeam.id,
          teamName: myTeam.name,
          opponentTeamId: opponent.id,
          opponentTeamName: opponent.name,
        }),
    });
  }
  // popTo returns to the screen underneath; navigate would stack a second copy of it.
  const returnToMatchup = (change: Pick<MatchupRouteParams, 'pendingPlayerId' | 'clearSelection'>) => {
    if (!backToMatchup) return;
    const { mode: _, ...params } = backToMatchup;
    navigation.popTo(MATCHUP_ROUTE[mode], { ...params, ...change });
  };
  if (backToMatchup) {
    actions.push({ label: `Use this ${mode} in flow`, onPress: () => returnToMatchup({ pendingPlayerId: playerId }) });
  }
  if (backToLiveScores) {
    actions.push({ label: 'Back to live scores', onPress: () => navigation.popTo('LiveScores', backToLiveScores) });
  }
  if (backToGamePrediction) {
    actions.push({
      label: 'Back to game prediction',
      onPress: () => navigation.popTo('GamePrediction', backToGamePrediction),
    });
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <LinearGradient colors={[COLORS.primaryDark, COLORS.primary]} style={styles.topStripe}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <Text style={styles.backText}>{'< Back'}</Text>
        </TouchableOpacity>
      </LinearGradient>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingLabel}>Loading card…</Text>
        </View>
      ) : error || !player ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error ?? 'Player not found'}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.retryBtnText}>Close</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, splitRow && styles.scrollContentWide]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.cardOuter, splitRow && styles.cardOuterRow]}>
            <View style={[styles.statsPanel, splitRow && styles.statsPanelSplit]}>
              <View style={styles.marbleHeader}>
                <Text style={styles.cardNo}>#{player.primaryNumber ?? '—'}</Text>
                <Text style={styles.nameBlock}>{player.fullName.toUpperCase()}</Text>
                <Text style={styles.bioLine}>
                  BATS: {player.batSide?.code ?? '—'} · THROWS: {player.pitchHand?.code ?? '—'}
                </Text>
                <Text style={styles.bioLine}>
                  POS: {player.position?.abbreviation ?? '—'}
                </Text>
              </View>

              {hitting && <HittingTable stats={hitting} />}
              {pitching && <PitchingTable stats={pitching} />}
            </View>

            <View style={[styles.photoPanel, splitRow && styles.photoPanelSplit]}>
              {!imageError ? (
                <Image
                  source={{ uri: getHeadshotUrl(player.id, 320) }}
                  style={styles.photo}
                  resizeMode="cover"
                  onError={() => setImageError(true)}
                />
              ) : (
                <View style={styles.photoFallback}>
                  <Text style={styles.photoFallbackLetter}>{player.fullName.charAt(0)}</Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.actions}>
            {actions.map(({ label, onPress }) => (
              <TouchableOpacity key={label} style={styles.secondaryBtn} onPress={onPress} accessibilityRole="button">
                <Text style={styles.secondaryBtnText}>{label}</Text>
              </TouchableOpacity>
            ))}
            {backToMatchup && (
              <TouchableOpacity
                style={styles.ghostBtn}
                onPress={() => returnToMatchup({ clearSelection: true })}
                accessibilityRole="button"
              >
                <Text style={styles.ghostBtnText}>Clear selection & return</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const tableStyles = StyleSheet.create({
  wrap: {
    marginTop: SPACING.md,
  },
  title: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    color: COLORS.textSecondary,
    marginBottom: SPACING.sm,
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  cell: {
    minWidth: 56,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.sm,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  cellLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.secondary,
    marginBottom: 2,
  },
  cellValue: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
});

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topStripe: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
  },
  backRow: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs + 2,
    marginTop: SPACING.xs,
  },
  backText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  scrollContentWide: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },
  cardOuter: {
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.white,
    ...SHADOW.md,
  },
  cardOuterRow: {
    flexDirection: 'row',
  },
  statsPanel: {
    padding: SPACING.md,
    flex: 1,
    backgroundColor: '#FCFDFE',
  },
  statsPanelSplit: {
    flex: 1.15,
    maxWidth: '58%',
  },
  marbleHeader: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.08)',
    paddingBottom: SPACING.sm + 2,
    marginBottom: SPACING.sm,
  },
  cardNo: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '900',
    color: COLORS.secondary,
  },
  nameBlock: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '900',
    color: COLORS.textPrimary,
    letterSpacing: 0.35,
    marginTop: SPACING.xs,
  },
  bioLine: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    marginTop: 4,
    fontWeight: '700',
  },
  photoPanel: {
    minHeight: 220,
    backgroundColor: '#1a1a2e',
  },
  photoPanelSplit: {
    flex: 0.85,
    minHeight: undefined,
  },
  photo: {
    width: '100%',
    height: '100%',
    minHeight: 280,
  },
  photoFallback: {
    flex: 1,
    minHeight: 280,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
  },
  photoFallbackLetter: {
    fontSize: 72,
    fontWeight: '900',
    color: COLORS.white,
  },
  actions: {
    marginTop: SPACING.md,
    gap: SPACING.md,
  },
  secondaryBtn: {
    backgroundColor: COLORS.white,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(0,45,114,0.16)',
    ...SHADOW.sm,
  },
  secondaryBtnText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    textAlign: 'center',
  },
  ghostBtn: {
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  ghostBtnText: {
    color: COLORS.textSecondary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  loadingLabel: {
    marginTop: SPACING.md,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  errorText: {
    color: COLORS.danger,
    textAlign: 'center',
    marginBottom: SPACING.md,
    fontWeight: '600',
  },
  retryBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  retryBtnText: {
    color: COLORS.white,
    fontWeight: '700',
  },
});
