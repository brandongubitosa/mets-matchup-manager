import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COLORS, SPACING, RADIUS, FONT_SIZE, MLB_TEAMS } from '../constants';
import { PlayerCard, TeamPicker, SearchBar, StepIndicator, SkeletonPlayerList, AnimatedCard } from '../components';
import { MatchupMode, MatchupRouteParams, RosterPlayer, RootStackParamList } from '../types';
import { getTeamBatters, getTeamPitchers, invalidateTeamRosterCache } from '../services/mlbApi';
import { useResponsiveLayout } from '../hooks';

type ScreenProps = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'BatterMatchup' | 'PitcherMatchup'>;
  route: { params: MatchupRouteParams };
};

const TEXT = {
  batter: { one: 'Batter', many: 'Batters' },
  pitcher: { one: 'Pitcher', many: 'Pitchers' },
};
const GRID_CARD_WIDTH = 190;

/** One team's batters or pitchers. A failed refresh keeps the players already on screen. */
const useRoster = (teamId: number | null, mode: MatchupMode) => {
  const [players, setPlayers] = useState<RosterPlayer[]>([]);
  const [loading, setLoading] = useState(teamId != null);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    if (teamId == null) return;
    const request = ++latestRequest.current;
    const result = await (mode === 'batter' ? getTeamBatters : getTeamPitchers)(teamId);
    if (request !== latestRequest.current) return;
    if (result.success) setPlayers(result.data);
    setError(result.success ? null : result.error);
    setLoading(false);
  }, [teamId, mode]);

  useEffect(() => {
    setPlayers([]);
    setLoading(teamId != null);
    load();
  }, [teamId, load]);

  const reload = useCallback(async () => {
    if (teamId != null) invalidateTeamRosterCache(teamId);
    await load();
  }, [teamId, load]);

  return { players, loading, error, reload };
};

const MatchupScreen: React.FC<ScreenProps & { mode: MatchupMode }> = ({ mode, navigation, route }) => {
  const { teamId, teamName, opponentTeamId, opponentTeamName, pendingPlayerId, clearSelection } = route.params;
  const opposingMode: MatchupMode = mode === 'batter' ? 'pitcher' : 'batter';

  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(opponentTeamId ?? null);
  const [selected, setSelected] = useState<RosterPlayer | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const mine = useRoster(teamId, mode);
  const opposing = useRoster(selectedTeamId, opposingMode);

  const { contentWidth } = useResponsiveLayout();
  const gridWidth = contentWidth - SPACING.md * 2;
  const columns = Math.max(2, Math.floor((gridWidth + SPACING.sm) / (GRID_CARD_WIDTH + SPACING.sm)));
  const cardWidth = (gridWidth - SPACING.sm * (columns - 1)) / columns;

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([mine.reload(), opposing.reload()]);
    setRefreshing(false);
  };

  useEffect(() => {
    if (!clearSelection) return;
    setSelected(null);
    navigation.setParams({ clearSelection: undefined });
  }, [clearSelection, navigation]);

  useEffect(() => {
    const player = mine.players.find((p) => p.id === pendingPlayerId);
    if (!player) return;
    setSelected(player);
    navigation.setParams({ pendingPlayerId: undefined });
  }, [pendingPlayerId, mine.players, navigation]);

  const openCard = (player: RosterPlayer) =>
    navigation.navigate('PlayerBackCard', {
      playerId: player.id,
      backToMatchup: { mode, teamId, teamName, opponentTeamId, opponentTeamName },
    });

  const openMatchup = (opponent: RosterPlayer) => {
    if (!selected) return;
    const [batterId, pitcherId] = mode === 'batter' ? [selected.id, opponent.id] : [opponent.id, selected.id];
    navigation.navigate('MatchupDetail', { batterId, pitcherId, mode });
  };

  const opponentName =
    opponentTeamId === selectedTeamId && opponentTeamName
      ? opponentTeamName
      : MLB_TEAMS[selectedTeamId ?? 0]?.name ?? 'Opponent';

  const renderGrid = (
    roster: ReturnType<typeof useRoster>,
    playerMode: MatchupMode,
    placeholder: string,
    onPick: (player: RosterPlayer) => void
  ) => {
    const query = searchQuery.toLowerCase();
    return (
      <>
        <SearchBar value={searchQuery} onChangeText={setSearchQuery} placeholder={placeholder} />
        <FlatList
          key={`${playerMode}-${columns}`}
          data={roster.players.filter((p) => p.fullName.toLowerCase().includes(query))}
          keyExtractor={(item) => item.id.toString()}
          numColumns={columns}
          columnWrapperStyle={styles.cardRow}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.primary} />}
          renderItem={({ item, index }) => (
            <AnimatedCard delay={index * 40}>
              <PlayerCard player={item} width={cardWidth} onPress={() => onPick(item)} />
            </AnimatedCard>
          )}
          contentContainerStyle={styles.cardGrid}
          ListEmptyComponent={
            roster.error && roster.players.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>Couldn't load players. {roster.error}</Text>
                <TouchableOpacity style={[styles.changePill, styles.retryPill]} onPress={roster.reload} accessibilityRole="button">
                  <Text style={styles.changePillText}>Try again</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.emptyText}>No {TEXT[playerMode].many.toLowerCase()} found</Text>
            )
          }
        />
      </>
    );
  };

  const renderStep = () => {
    if (mine.loading || (selected && opposing.loading)) {
      return (
        <View style={styles.skeletonContainer}>
          <SkeletonPlayerList count={5} />
        </View>
      );
    }
    if (!selected) {
      return renderGrid(mine, mode, `Search ${teamName} ${TEXT[mode].many.toLowerCase()}...`, (player) => {
        // Select before navigating, so Back returns with this player chosen.
        setSelected(player);
        setSearchQuery('');
        openCard(player);
      });
    }
    if (!selectedTeamId) {
      return (
        <>
          <View style={styles.selectedPlayer}>
            <PlayerCard player={selected} variant="list" selected onPress={() => openCard(selected)} />
            <Text style={styles.tapToChange}>Tap for full card · use card to clear or change</Text>
          </View>
          <TeamPicker selectedTeamId={selectedTeamId} onSelectTeam={setSelectedTeamId} excludeTeamId={teamId} />
        </>
      );
    }
    return (
      <>
        <View style={styles.matchupBanner}>
          <Text style={styles.matchupText}>
            {selected.fullName} vs. {opponentName}
          </Text>
          <View style={styles.changeButtons}>
            <TouchableOpacity style={styles.changePill} onPress={() => setSelected(null)}>
              <Text style={styles.changePillText}>Change {TEXT[mode].one}</Text>
            </TouchableOpacity>
            {!opponentTeamId && (
              <TouchableOpacity style={styles.changePill} onPress={() => setSelectedTeamId(null)}>
                <Text style={styles.changePillText}>Change Team</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
        {renderGrid(opposing, opposingMode, `Search ${TEXT[opposingMode].many.toLowerCase()}...`, openMatchup)}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient colors={[COLORS.primaryDark, COLORS.primary]} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>{'< Back'}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{teamName} {TEXT[mode].many}</Text>
        <Text style={styles.headerSubtitle}>vs. Opposing {TEXT[opposingMode].many}</Text>
      </LinearGradient>

      <StepIndicator
        steps={[{ label: TEXT[mode].one }, { label: 'Team' }, { label: TEXT[opposingMode].one }]}
        currentStep={!selected ? 0 : !selectedTeamId ? 1 : 2}
      />
      {renderStep()}
    </SafeAreaView>
  );
};

export const BatterMatchupScreen: React.FC<ScreenProps> = (props) => <MatchupScreen mode="batter" {...props} />;
export const PitcherMatchupScreen: React.FC<ScreenProps> = (props) => <MatchupScreen mode="pitcher" {...props} />;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  backBtn: {
    marginBottom: SPACING.xs,
  },
  backBtnText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    opacity: 0.9,
  },
  headerTitle: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: '800',
    color: COLORS.white,
  },
  headerSubtitle: {
    fontSize: FONT_SIZE.md,
    color: COLORS.white,
    opacity: 0.7,
    marginTop: 2,
  },
  cardGrid: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  cardRow: {
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  skeletonContainer: {
    flex: 1,
    paddingTop: SPACING.sm,
  },
  selectedPlayer: {
    backgroundColor: COLORS.white,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  tapToChange: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: SPACING.xs,
  },
  matchupBanner: {
    backgroundColor: COLORS.white,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  matchupText: {
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    color: COLORS.primary,
    textAlign: 'center',
  },
  changeButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.sm,
    gap: SPACING.sm,
  },
  changePill: {
    backgroundColor: COLORS.borderLight,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADIUS.full,
  },
  changePillText: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  retryPill: {
    backgroundColor: COLORS.white,
  },
  emptyState: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.textMuted,
    marginTop: 40,
    fontSize: FONT_SIZE.base,
  },
});
