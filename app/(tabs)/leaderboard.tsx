import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LogIn,
  Play,
  Trophy,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDisplayDate, getDayOfWeek } from '../../src/data/puzzles';
import { formatTime } from '../../src/engine/board';
import {
  fetchDailyLeaderboard,
  type LeaderboardEntry,
} from '../../src/services/cloudSync';
import { useApp } from '../../src/store/AppContext';
import { FONTS } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeContext';

export default function LeaderboardScreen() {
  const router = useRouter();
  const { date: paramDate } = useLocalSearchParams<{ date?: string }>();
  const { colors } = useTheme();
  const { puzzles, progressByDate, user, cloudSyncSeq } = useApp();

  const latestDate = puzzles[0]?.date ?? '';
  const [selectedDate, setSelectedDate] = useState<string>(
    paramDate && puzzles.some((p) => p.date === paramDate) ? paramDate : latestDate
  );

  // Follow ?date=... route param when jumping from VictoryModal
  useEffect(() => {
    if (paramDate && puzzles.some((p) => p.date === paramDate)) {
      setSelectedDate(paramDate);
    }
  }, [paramDate, puzzles]);

  const currentIdx = useMemo(
    () => puzzles.findIndex((p) => p.date === selectedDate),
    [puzzles, selectedDate]
  );

  // puzzles is newest-first: idx + 1 is older (prev), idx - 1 is newer (next)
  const canPrev = currentIdx >= 0 && currentIdx < puzzles.length - 1;
  const canNext = currentIdx > 0;

  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBoard = useCallback(
    async (isRefresh = false) => {
      if (!selectedDate) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const rows = await fetchDailyLeaderboard(selectedDate);
        setEntries(rows);
      } catch {
        setErrorMsg('Could not load leaderboard. Check your connection and pull to retry.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedDate]
  );

  useFocusEffect(
    useCallback(() => {
      void loadBoard(false);
    }, [loadBoard])
  );

  // Also refresh when a cloud sync or solve upload finishes while this tab is mounted
  useEffect(() => {
    if (cloudSyncSeq > 0) {
      void loadBoard(false);
    }
  }, [cloudSyncSeq, loadBoard]);

  const userProgress = selectedDate ? progressByDate[selectedDate] : undefined;
  const userSolved = Boolean(userProgress?.completed);

  const renderRow = ({ item, index }: { item: LeaderboardEntry; index: number }) => {
    const rank = index + 1;
    const isMe = Boolean(user && item.user_id === user.id);
    const rankBg =
      rank === 1
        ? colors.cellSelected
        : rank === 2 || rank === 3
          ? colors.cellPeer
          : colors.surfaceSubtle;

    return (
      <View
        style={[
          styles.row,
          {
            backgroundColor: isMe ? colors.accentGoldSoft : colors.surface,
            borderColor: isMe ? colors.accentGold : colors.border,
          },
        ]}
      >
        <View style={[styles.rankBadge, { backgroundColor: rankBg }]}>
          <Text style={[styles.rankText, { color: colors.ink }]}>#{rank}</Text>
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.nameRow}>
            <Text
              numberOfLines={1}
              style={[styles.playerName, { color: colors.ink }]}
            >
              {item.display_name}
            </Text>
            {isMe && (
              <View style={[styles.youPill, { backgroundColor: colors.accent }]}>
                <Text style={[styles.youText, { color: colors.accentContrast }]}>
                  YOU
                </Text>
              </View>
            )}
          </View>
          <View style={styles.metaRow}>
            {item.clean_solve ? (
              <>
                <CheckCircle2 size={11} color={colors.success} strokeWidth={2.3} />
                <Text style={[styles.cleanText, { color: colors.success }]}>Clean</Text>
              </>
            ) : (
              <Text style={[styles.metaText, { color: colors.inkMuted }]}>
                {item.hints_used} hint{item.hints_used === 1 ? '' : 's'} ·{' '}
                {item.mistakes_count} mistake{item.mistakes_count === 1 ? '' : 's'}
              </Text>
            )}
          </View>
        </View>

        <Text style={[styles.timeText, { color: colors.ink }]}>
          {formatTime(item.elapsed_seconds)}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.bg }]}
      edges={['top', 'left', 'right']}
    >
      <View style={styles.wrapper}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: colors.ink }]}>Daily Ranks</Text>
            <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
              Fastest verified NYT Hard solves
            </Text>
          </View>
          {selectedDate !== latestDate && latestDate ? (
            <Pressable
              onPress={() => setSelectedDate(latestDate)}
              style={[
                styles.latestPill,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.latestText, { color: colors.ink }]}>Latest</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Date Selector */}
        <View
          style={[
            styles.dateBar,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Pressable
            disabled={!canPrev}
            onPress={() => {
              if (canPrev) setSelectedDate(puzzles[currentIdx + 1].date);
            }}
            hitSlop={10}
            style={{ padding: 6, opacity: canPrev ? 1 : 0.25 }}
          >
            <View pointerEvents="none">
              <ChevronLeft size={20} color={colors.ink} />
            </View>
          </Pressable>

          <View style={{ alignItems: 'center' }}>
            <Text style={[styles.dateTitle, { color: colors.ink }]}>
              {selectedDate ? formatDisplayDate(selectedDate, 'medium') : '—'}
            </Text>
            <Text style={[styles.dateSub, { color: colors.inkMuted }]}>
              {selectedDate ? getDayOfWeek(selectedDate) : ''}
              {entries.length > 0
                ? ` · ${entries.length} player${entries.length === 1 ? '' : 's'}`
                : ''}
            </Text>
          </View>

          <Pressable
            disabled={!canNext}
            onPress={() => {
              if (canNext) setSelectedDate(puzzles[currentIdx - 1].date);
            }}
            hitSlop={10}
            style={{ padding: 6, opacity: canNext ? 1 : 0.25 }}
          >
            <View pointerEvents="none">
              <ChevronRight size={20} color={colors.ink} />
            </View>
          </Pressable>
        </View>

        {/* Callout banner */}
        {!user ? (
          <Pressable
            onPress={() => router.push('/auth')}
            style={[
              styles.banner,
              { backgroundColor: colors.cellPeer, borderColor: colors.accentGold },
            ]}
          >
            <LogIn size={16} color={colors.ink} strokeWidth={2} />
            <Text style={[styles.bannerText, { color: colors.ink }]}>
              Sign in to post your solve times and sync across devices.
            </Text>
            <ChevronRight size={16} color={colors.inkSecondary} />
          </Pressable>
        ) : !userSolved && selectedDate ? (
          <Pressable
            onPress={() => router.push(`/game/${selectedDate}`)}
            style={[
              styles.banner,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}
          >
            <Play size={15} color={colors.ink} fill={colors.ink} />
            <Text style={[styles.bannerText, { color: colors.ink }]}>
              Solve this puzzle to join {formatDisplayDate(selectedDate, 'short')}&apos;s board.
            </Text>
            <ChevronRight size={16} color={colors.inkSecondary} />
          </Pressable>
        ) : null}

        {/* List */}
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.ink} />
          </View>
        ) : errorMsg ? (
          <View style={styles.centerBox}>
            <Text style={[styles.emptyBody, { color: colors.errorInk }]}>{errorMsg}</Text>
            <Pressable
              onPress={() => void loadBoard(false)}
              style={[styles.retryBtn, { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.retryText, { color: colors.accentContrast }]}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={entries}
            keyExtractor={(item) => `${item.puzzle_date}:${item.user_id}`}
            renderItem={renderRow}
            contentContainerStyle={{ gap: 8, paddingBottom: 28, flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadBoard(true)}
                tintColor={colors.ink}
              />
            }
            ListEmptyComponent={
              <View style={styles.centerBox}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceSubtle }]}>
                  <Trophy size={26} color={colors.accentGold} strokeWidth={2} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.ink }]}>
                  No scores yet
                </Text>
                <Text style={[styles.emptyBody, { color: colors.inkSecondary }]}>
                  Be the first to solve this NYT Hard puzzle and claim #1!
                </Text>
                {selectedDate ? (
                  <Pressable
                    onPress={() => router.push(`/game/${selectedDate}`)}
                    style={[styles.retryBtn, { backgroundColor: colors.accent }]}
                  >
                    <Text style={[styles.retryText, { color: colors.accentContrast }]}>
                      Play Puzzle
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  wrapper: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: FONTS.serifBold,
    fontSize: 30,
  },
  subtitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
  },
  latestPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  latestText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
  },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  dateTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 19,
  },
  dateSub: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    marginTop: 1,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  bannerText: {
    flex: 1,
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    lineHeight: 17,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  rankBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontFamily: FONTS.sansBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  playerName: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
    flexShrink: 1,
  },
  youPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  youText: {
    fontFamily: FONTS.sansBold,
    fontSize: 9,
    letterSpacing: 0.5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cleanText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11,
  },
  metaText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
  },
  timeText: {
    fontFamily: FONTS.sansBold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
    gap: 10,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 21,
  },
  emptyBody: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  retryText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
  },
});

