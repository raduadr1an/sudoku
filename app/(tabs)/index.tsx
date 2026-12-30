import { useRouter } from 'expo-router';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  RefreshCw,
  Settings,
  Shuffle,
  Trophy,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MiniBoardPreview } from '../../src/components/MiniBoardPreview';
import {
  formatDisplayDate,
  getLocalIsoDate,
  pickRandomUnsolved,
} from '../../src/data/puzzles';
import { formatTime, getFillProgress, hasAnyProgress } from '../../src/engine/board';
import { computeStats } from '../../src/engine/stats';
import { useApp } from '../../src/store/AppContext';
import { FONTS } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeContext';

export default function TodayScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    puzzles,
    puzzleByDate,
    progressByDate,
    lastPlayedDate,
    syncStatus,
    triggerSync,
  } = useApp();

  const todayIso = getLocalIsoDate();
  const featuredPuzzle = puzzles[0];
  const featuredProgress = featuredPuzzle ? progressByDate[featuredPuzzle.date] : undefined;
  const featuredStarted = featuredPuzzle
    ? hasAnyProgress(featuredProgress, featuredPuzzle)
    : false;
  const featuredFill =
    featuredPuzzle && featuredProgress
      ? getFillProgress(featuredProgress.values, featuredPuzzle.puzzle)
      : null;

  const stats = useMemo(
    () => computeStats(progressByDate, puzzles.length, undefined, puzzleByDate),
    [progressByDate, puzzles.length, puzzleByDate]
  );

  const continueCandidate = useMemo(() => {
    if (
      lastPlayedDate &&
      featuredPuzzle &&
      lastPlayedDate !== featuredPuzzle.date
    ) {
      const p = puzzleByDate.get(lastPlayedDate);
      const prog = progressByDate[lastPlayedDate];
      if (p && prog && !prog.completed && hasAnyProgress(prog, p)) {
        return { puzzle: p, progress: prog };
      }
    }
    // Otherwise pick most recently updated unfinished puzzle that isn't featured
    const unfinished = Object.values(progressByDate)
      .filter(
        (prog) =>
          !prog.completed &&
          featuredPuzzle &&
          prog.date !== featuredPuzzle.date &&
          puzzleByDate.has(prog.date)
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (unfinished.length > 0) {
      const prog = unfinished[0];
      const p = puzzleByDate.get(prog.date)!;
      if (hasAnyProgress(prog, p)) return { puzzle: p, progress: prog };
    }
    return null;
  }, [lastPlayedDate, featuredPuzzle, puzzleByDate, progressByDate]);

  const syncLabel =
    syncStatus === 'syncing'
      ? 'Syncing…'
      : syncStatus === 'updated'
        ? 'Updated'
        : syncStatus === 'offline'
          ? 'Offline Archive'
          : 'Up to date';

  const handleRandomUnsolved = () => {
    const picked = pickRandomUnsolved(puzzles, progressByDate, featuredPuzzle?.date);
    if (picked) {
      router.push(`/game/${picked.date}`);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Masthead */}
        <View style={[styles.masthead, { borderBottomColor: colors.gridBold }]}>
          <View style={styles.mastheadTop}>
            <Text style={[styles.editionLabel, { color: colors.inkMuted }]}>
              {formatDisplayDate(todayIso, 'long').toUpperCase()}
            </Text>
            <Pressable
              onPress={() => router.push('/settings')}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Open settings"
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}
            >
              <View pointerEvents="none">
                <Settings size={18} color={colors.ink} strokeWidth={1.8} />
              </View>
            </Pressable>
          </View>
          <Text style={[styles.brandTitle, { color: colors.ink }]}>The Hard Edition</Text>
          <View style={styles.mastheadSub}>
            <Text style={[styles.subText, { color: colors.inkSecondary }]}>
              {puzzles.length.toLocaleString()} NYT Hard Sudoku Puzzles
            </Text>
            <Pressable
              onPress={() => void triggerSync()}
              disabled={syncStatus === 'syncing'}
              style={[
                styles.syncPill,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}
            >
              {syncStatus === 'syncing' ? (
                <ActivityIndicator size="small" color={colors.inkSecondary} />
              ) : (
                <RefreshCw size={11} color={colors.inkSecondary} strokeWidth={2.2} />
              )}
              <Text style={[styles.syncText, { color: colors.inkSecondary }]}>{syncLabel}</Text>
            </Pressable>
          </View>
        </View>

        {/* Featured Today's Puzzle Card */}
        {featuredPuzzle && (
          <View
            style={[
              styles.featuredCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.featuredHeader}>
              <View style={styles.featuredTextCol}>
                <View style={styles.eyebrowRow}>
                  <View style={[styles.hardPill, { backgroundColor: colors.accent }]}>
                    <Text style={[styles.hardPillText, { color: colors.accentContrast }]}>
                      HARD
                    </Text>
                  </View>
                  <Text style={[styles.latestTag, { color: colors.inkMuted }]}>
                    {featuredPuzzle.date === todayIso ? "TODAY'S PUZZLE" : 'LATEST PUZZLE'}
                  </Text>
                </View>

                <Text style={[styles.featuredDate, { color: colors.ink }]}>
                  {formatDisplayDate(featuredPuzzle.date, 'medium')}
                </Text>

                <Text style={[styles.clueMeta, { color: colors.inkSecondary }]}>
                  {featuredPuzzle.clueCount} clues · Unique solution
                </Text>

                {/* Status Badge */}
                {featuredProgress?.completed ? (
                  <View style={[styles.statusBadge, { backgroundColor: colors.successSoft }]}>
                    <CheckCircle2 size={13} color={colors.success} />
                    <Text style={[styles.statusText, { color: colors.success }]}>
                      Solved in {formatTime(featuredProgress.elapsedSeconds)}
                    </Text>
                  </View>
                ) : featuredStarted && featuredProgress && featuredFill ? (
                  <View style={[styles.statusBadge, { backgroundColor: colors.accentGoldSoft }]}>
                    <Clock size={13} color={colors.accentGold} />
                    <Text style={[styles.statusText, { color: colors.accentGold }]}>
                      {Math.round(featuredFill.ratio * 100)}% ·{' '}
                      {formatTime(featuredProgress.elapsedSeconds)}
                    </Text>
                  </View>
                ) : (
                  <Text style={[styles.unstartedHint, { color: colors.inkMuted }]}>
                    Ready to solve offline
                  </Text>
                )}
              </View>

              <MiniBoardPreview
                puzzle={featuredPuzzle.puzzle}
                values={featuredProgress?.values}
                size={104}
              />
            </View>

            <Pressable
              onPress={() => router.push(`/game/${featuredPuzzle.date}`)}
              style={({ pressed }) => [
                styles.playBtn,
                {
                  backgroundColor: colors.accent,
                  opacity: pressed ? 0.88 : 1,
                },
              ]}
            >
              <Text style={[styles.playBtnText, { color: colors.accentContrast }]}>
                {featuredProgress?.completed
                  ? 'View Completed Puzzle'
                  : featuredStarted
                    ? 'Continue Puzzle'
                    : 'Play Puzzle'}
              </Text>
              <ChevronRight size={17} color={colors.accentContrast} />
            </Pressable>
          </View>
        )}

        {/* Continue Last Played Shortcut */}
        {continueCandidate && (
          <Pressable
            onPress={() => router.push(`/game/${continueCandidate.puzzle.date}`)}
            style={({ pressed }) => [
              styles.rowCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={styles.rowCardLeft}>
              <Text style={[styles.rowEyebrow, { color: colors.inkMuted }]}>
                CONTINUE ARCHIVE
              </Text>
              <Text style={[styles.rowTitle, { color: colors.ink }]}>
                {formatDisplayDate(continueCandidate.puzzle.date, 'medium')}
              </Text>
              <Text style={[styles.rowMeta, { color: colors.inkSecondary }]}>
                {Math.round(
                  getFillProgress(
                    continueCandidate.progress.values,
                    continueCandidate.puzzle.puzzle
                  ).ratio * 100
                )}
                % filled · {formatTime(continueCandidate.progress.elapsedSeconds)}
              </Text>
            </View>
            <ChevronRight size={20} color={colors.inkMuted} />
          </Pressable>
        )}

        {/* Random Unsolved Hard */}
        <Pressable
          onPress={handleRandomUnsolved}
          style={({ pressed }) => [
            styles.randomCard,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
              opacity: pressed ? 0.82 : 1,
            },
          ]}
        >
          <View style={[styles.randomIcon, { backgroundColor: colors.surface }]}>
            <Shuffle size={18} color={colors.ink} strokeWidth={2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.randomTitle, { color: colors.ink }]}>
              Random Unsolved Hard
            </Text>
            <Text style={[styles.randomMeta, { color: colors.inkSecondary }]}>
              Jump into a fresh puzzle from the 2023–2026 archive
            </Text>
          </View>
          <ChevronRight size={18} color={colors.inkMuted} />
        </Pressable>

        {/* Compact Stats Strip */}
        <View style={styles.statsStrip}>
          <Pressable
            onPress={() => router.push('/(tabs)/stats')}
            style={[
              styles.statTile,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <CheckCircle2 size={16} color={colors.success} strokeWidth={2} />
            <Text style={[styles.statVal, { color: colors.ink }]}>{stats.totalSolved}</Text>
            <Text style={[styles.statLbl, { color: colors.inkMuted }]}>Solved</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/stats')}
            style={[
              styles.statTile,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Flame size={16} color={colors.accentGold} strokeWidth={2} />
            <Text style={[styles.statVal, { color: colors.ink }]}>{stats.currentStreak}</Text>
            <Text style={[styles.statLbl, { color: colors.inkMuted }]}>Streak</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/stats')}
            style={[
              styles.statTile,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Trophy size={16} color={colors.playerDigit} strokeWidth={2} />
            <Text style={[styles.statVal, { color: colors.ink }]}>
              {stats.bestTimeSeconds !== null ? formatTime(stats.bestTimeSeconds) : '—'}
            </Text>
            <Text style={[styles.statLbl, { color: colors.inkMuted }]}>Best Time</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 32,
    gap: 16,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  masthead: {
    paddingBottom: 14,
    borderBottomWidth: 2,
    gap: 6,
  },
  mastheadTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editionLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 1.4,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  mastheadSub: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  subText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  syncText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
  },
  featuredCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 16,
  },
  featuredHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 14,
  },
  featuredTextCol: {
    flex: 1,
    gap: 6,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hardPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  hardPillText: {
    fontFamily: FONTS.sansBold,
    fontSize: 9,
    letterSpacing: 0.9,
  },
  latestTag: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
  },
  featuredDate: {
    fontFamily: FONTS.serifBold,
    fontSize: 24,
    lineHeight: 28,
    marginTop: 2,
  },
  clueMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 4,
  },
  statusText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  unstartedHint: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    marginTop: 4,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 12,
  },
  playBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  rowCardLeft: {
    gap: 2,
  },
  rowEyebrow: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 1,
  },
  rowTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 19,
  },
  rowMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  randomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  randomIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  randomTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
  },
  randomMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    marginTop: 1,
  },
  statsStrip: {
    flexDirection: 'row',
    gap: 10,
  },
  statTile: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 4,
  },
  statVal: {
    fontFamily: FONTS.sansBold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  statLbl: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
  },
});

