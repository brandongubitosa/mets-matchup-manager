import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  FlatList,
  ActivityIndicator,
  TextInput,
  Animated,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SPACING, RADIUS, FONT_SIZE, TEAM_LIST } from '../constants';
import { HomeScreenNavigationProp, TodaysGame, Player } from '../types';
import { usePersistedTeam, useResponsiveLayout, usePredictionHistory } from '../hooks';
import { getLiveScores } from '../services/mlbApi';
import { isGameInProgress } from '../utils/liveGame';
import { TodaysGameCard, TeamLogo, AnimatedCard } from '../components';

const HOME_LIVE_POLL_MS = 30_000;

type HomeScreenProps = {
  navigation: HomeScreenNavigationProp;
};

const Strip: React.FC<{ icon: string; label: string; onPress: () => void; children: React.ReactNode }> = ({
  icon,
  label,
  onPress,
  children,
}) => (
  <TouchableOpacity
    style={styles.recordStrip}
    onPress={onPress}
    activeOpacity={0.8}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    <Text style={styles.recordStripIcon}>{icon}</Text>
    {children}
    <Text style={styles.recordStripArrow}>›</Text>
  </TouchableOpacity>
);

const QuickBox: React.FC<{
  delay: number;
  colors: readonly [string, string];
  eyebrow: string;
  title: string;
  subtitle: string;
  label: string;
  hint: string;
  onPress: () => void;
  live?: boolean;
}> = ({ delay, colors, eyebrow, title, subtitle, label, hint, onPress, live }) => (
  <AnimatedCard
    delay={delay}
    style={styles.quickBoxWrapper}
    accessibilityLabel={label}
    accessibilityHint={hint}
    onPress={onPress}
  >
    <LinearGradient colors={colors} style={styles.quickBox} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
      {live && (
        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.liveBadgeText}>LIVE</Text>
        </View>
      )}
      <Text style={styles.quickBoxEyebrow}>{eyebrow}</Text>
      <Text style={styles.quickBoxTitle}>{title}</Text>
      <Text style={styles.quickBoxSubtitle}>{subtitle}</Text>
      <View style={styles.quickBoxArrowWrap}>
        <Text style={styles.quickBoxArrow}>›</Text>
      </View>
    </LinearGradient>
  </AnimatedCard>
);

export const HomeScreen: React.FC<HomeScreenProps> = ({ navigation }) => {
  const isFocused = useIsFocused();
  const { team: selectedTeam, setTeam: setSelectedTeam, isLoading } = usePersistedTeam();
  const { isTablet } = useResponsiveLayout();
  const { stats: predStats, reload: reloadPredictions } = usePredictionHistory();
  const [hasLiveGames, setHasLiveGames] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [teamSearch, setTeamSearch] = useState('');
  const logoScale = useRef(new Animated.Value(0.8)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 8 }),
      Animated.timing(logoOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, [logoScale, logoOpacity]);

  useEffect(() => {
    if (!isFocused) return;
    reloadPredictions();
    let cancelled = false;

    const tick = async () => {
      const result = await getLiveScores();
      if (cancelled || !result.success) return;
      setHasLiveGames(result.data.some(isGameInProgress));
    };

    tick();
    const id = setInterval(tick, HOME_LIVE_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [isFocused, reloadPredictions]);

  const closePicker = () => {
    setShowPicker(false);
    setTeamSearch('');
  };

  const filteredTeams = teamSearch
    ? TEAM_LIST.filter(
        (t) =>
          t.name.toLowerCase().includes(teamSearch.toLowerCase()) ||
          t.abbreviation.toLowerCase().includes(teamSearch.toLowerCase())
      )
    : TEAM_LIST;

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <LinearGradient colors={[COLORS.primaryDark, COLORS.primary, COLORS.primaryLight]} style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.white} />
        </LinearGradient>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={[COLORS.primaryDark, COLORS.primary, COLORS.primaryLight]}
        style={styles.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
      >
        <Animated.View style={{ transform: [{ scale: logoScale }], opacity: logoOpacity }}>
          <TeamLogo teamId={selectedTeam.id} size={40} />
        </Animated.View>

        <View style={styles.headerTextGroup}>
          <Text style={styles.heroTitle}>{selectedTeam.abbreviation}</Text>
          <Text style={styles.heroSubtitle} numberOfLines={1}>
            {selectedTeam.name} · Matchup Manager
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => setShowPicker(true)}
          style={styles.changeTeamPill}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Change team"
        >
          <Text style={styles.changeTeamText}>Change team</Text>
        </TouchableOpacity>
      </LinearGradient>

      <View
        style={[
          styles.content,
          isTablet && styles.contentWide,
        ]}
      >
        <AnimatedCard delay={0} style={styles.gameCardWrapper}>
          <TodaysGameCard
            teamId={selectedTeam.id}
            teamName={selectedTeam.name}
            onViewMatchups={(opponentId: number, opponentName: string) =>
              navigation.navigate('BatterMatchup', {
                teamId: selectedTeam.id,
                teamName: selectedTeam.name,
                opponentTeamId: opponentId,
                opponentTeamName: opponentName,
              })
            }
            onPredictGame={(game: TodaysGame, opposingPitcher: Player | null) =>
              navigation.navigate('GamePrediction', {
                teamId: selectedTeam.id,
                teamName: selectedTeam.name,
                opponentTeamId: game.opponent.id,
                opponentTeamName: game.opponent.name,
                isHome: game.isHome,
                gameId: game.gameId,
                teamPitcherId: game.myProbablePitcher?.id,
                opponentPitcherId: opposingPitcher?.id,
              })
            }
            onPlayerPress={(playerId, opponentTeamId, opponentTeamName) =>
              navigation.navigate('PlayerBackCard', {
                playerId,
                gameTeams: [selectedTeam, { id: opponentTeamId, name: opponentTeamName }],
              })
            }
          />
        </AnimatedCard>

        <Strip
          icon="🏆"
          label="View prediction record"
          onPress={() => navigation.navigate('PredictionHistory', { teamId: selectedTeam.id })}
        >
          {predStats.total === 0 ? (
            <Text style={styles.recordStripText}>My Prediction Record</Text>
          ) : (
            <>
              <Text style={styles.recordStripRecord}>
                {predStats.correct}–{predStats.incorrect}
              </Text>
              <Text style={styles.recordStripDot}>·</Text>
              <Text style={styles.recordStripText}>
                {Math.round(predStats.accuracy * 100)}% accuracy
                {predStats.pending > 0 ? `  (${predStats.pending} pending)` : ''}
              </Text>
            </>
          )}
        </Strip>

        <Strip
          icon="📈"
          label="Open season builder"
          onPress={() => navigation.navigate('SeasonBuilder', { teamId: selectedTeam.id })}
        >
          <Text style={styles.recordStripText}>Season Builder · project next year's record</Text>
        </Strip>

        <View style={styles.quickRow}>
          <QuickBox
            delay={60}
            colors={['#0A0A0A', '#1A1A2E']}
            live={hasLiveGames}
            eyebrow={hasLiveGames ? 'In progress now' : 'Today'}
            title="Live Scores"
            subtitle="Tap any game for details"
            label={hasLiveGames ? 'Open live scoreboard, games in progress' : 'Open live scoreboard'}
            hint="Shows today games and scores"
            onPress={() => navigation.navigate('LiveScores', { highlightTeamId: selectedTeam.id })}
          />
          <QuickBox
            delay={110}
            colors={[COLORS.primaryDark, COLORS.primary]}
            eyebrow="Hitters"
            title="Batters"
            subtitle="Splits, matchups, trends"
            label="Open batter matchups"
            hint="Pick a batter and opposing pitcher to view stats"
            onPress={() =>
              navigation.navigate('BatterMatchup', { teamId: selectedTeam.id, teamName: selectedTeam.name })
            }
          />
          <QuickBox
            delay={160}
            colors={[COLORS.secondary, '#A0001F']}
            eyebrow="Arsenal"
            title="Pitchers"
            subtitle="Fatigue, form, edges"
            label="Open pitcher matchups"
            hint="Pick a pitcher and opposing batter to view stats"
            onPress={() =>
              navigation.navigate('PitcherMatchup', { teamId: selectedTeam.id, teamName: selectedTeam.name })
            }
          />
        </View>
      </View>

      <Modal
        visible={showPicker}
        animationType="slide"
        transparent
        accessibilityViewIsModal
        onRequestClose={closePicker}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalKeyboardRoot}
        >
          <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Your Team</Text>
              <TouchableOpacity
                onPress={closePicker}
                style={styles.modalCloseIcon}
                accessibilityRole="button"
                accessibilityLabel="Close team picker"
                accessibilityHint="Closes the team list and clears search"
              >
                <Text style={styles.modalCloseText}>x</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.modalSearchContainer}>
              <Text style={styles.searchIcon}>Search</Text>
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search teams..."
                placeholderTextColor={COLORS.textMuted}
                value={teamSearch}
                onChangeText={setTeamSearch}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {teamSearch.length > 0 && (
                <TouchableOpacity
                  onPress={() => setTeamSearch('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear team search"
                  accessibilityHint="Removes text from the team search field"
                >
                  <Text style={styles.searchClear}>x</Text>
                </TouchableOpacity>
              )}
            </View>

            <FlatList
              data={filteredTeams}
              keyExtractor={(item) => item.id.toString()}
              renderItem={({ item }) => {
                const isSelected = item.id === selectedTeam.id;
                return (
                  <TouchableOpacity
                    style={[styles.teamOption, isSelected && styles.teamOptionSelected]}
                    onPress={() => { setSelectedTeam(item); closePicker(); }}
                    activeOpacity={0.6}
                  >
                    <TeamLogo teamId={item.id} size={36} />
                    <View style={styles.teamOptionInfo}>
                      <Text style={[styles.teamOptionText, isSelected && styles.teamOptionTextSelected]}>
                        {item.name}
                      </Text>
                      <Text style={styles.teamOptionAbbr}>{item.abbreviation}</Text>
                    </View>
                    {isSelected && <View style={styles.selectedDot} />}
                  </TouchableOpacity>
                );
              }}
              ItemSeparatorComponent={() => <View style={styles.teamOptionSeparator} />}
            />
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md - 2,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  headerTextGroup: {
    flex: 1,
  },
  heroTitle: {
    fontSize: FONT_SIZE.xxl,
    fontWeight: '900',
    color: COLORS.white,
    letterSpacing: 1,
    lineHeight: FONT_SIZE.xxl + 2,
  },
  heroSubtitle: {
    fontSize: FONT_SIZE.xs,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  changeTeamPill: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  changeTeamText: {
    color: COLORS.white,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  content: {
    flex: 1,
    padding: SPACING.sm,
    gap: SPACING.sm,
  },
  contentWide: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  gameCardWrapper: {
    flex: 1,
  },
  recordStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  recordStripIcon: {
    fontSize: 14,
  },
  recordStripRecord: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  recordStripDot: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    fontWeight: '400',
  },
  recordStripText: {
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    color: COLORS.textSecondary,
    flex: 1,
  },
  recordStripArrow: {
    fontSize: FONT_SIZE.lg,
    color: COLORS.textMuted,
    fontWeight: '700',
  },
  quickRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  quickBoxWrapper: {
    flex: 1,
  },
  quickBox: {
    borderRadius: RADIUS.md,
    padding: SPACING.sm + 2,
    minHeight: 108,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 2,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  quickBoxEyebrow: {
    fontSize: 9,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.78)',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  quickBoxTitle: {
    fontSize: FONT_SIZE.base,
    fontWeight: '800',
    color: COLORS.white,
    textAlign: 'left',
    lineHeight: FONT_SIZE.base + 1,
  },
  quickBoxSubtitle: {
    fontSize: FONT_SIZE.xs,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '600',
    lineHeight: FONT_SIZE.xs + 3,
  },
  quickBoxArrowWrap: {
    width: '100%',
    alignItems: 'flex-end',
  },
  quickBoxArrow: {
    fontSize: FONT_SIZE.lg,
    color: 'rgba(255,255,255,0.6)',
    fontWeight: '700',
    lineHeight: FONT_SIZE.lg,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239,68,68,0.25)',
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    gap: 3,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.danger,
  },
  liveBadgeText: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '800',
    color: COLORS.danger,
    letterSpacing: 0.8,
  },
  modalKeyboardRoot: {
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: '82%',
    paddingBottom: SPACING.xl,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.lightGray,
    alignSelf: 'center',
    marginTop: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  modalTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modalCloseIcon: {
    position: 'absolute',
    right: SPACING.md,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.borderLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseText: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  modalSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    marginHorizontal: SPACING.md,
    marginVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
  },
  searchIcon: {
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginRight: SPACING.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  modalSearchInput: {
    flex: 1,
    height: 42,
    fontSize: FONT_SIZE.base,
    color: COLORS.textPrimary,
  },
  searchClear: {
    fontSize: FONT_SIZE.md,
    color: COLORS.textMuted,
    padding: SPACING.xs,
  },
  teamOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  teamOptionSelected: {
    backgroundColor: COLORS.borderLight,
  },
  teamOptionInfo: {
    flex: 1,
    marginLeft: SPACING.sm,
  },
  teamOptionText: {
    fontSize: FONT_SIZE.base,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  teamOptionTextSelected: {
    fontWeight: '700',
    color: COLORS.primary,
  },
  teamOptionAbbr: {
    fontSize: FONT_SIZE.xs,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  teamOptionSeparator: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginLeft: 60,
  },
  selectedDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
  },
});
