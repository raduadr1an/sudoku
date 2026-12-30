import { useRouter } from 'expo-router';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  formatDisplayDate,
  getAvailableYears,
  getDayOfWeek,
  getMonthGrid,
  getMonthTitle,
  parseIsoDateParts,
} from '../../src/data/puzzles';
import { formatTime, getFillProgress, hasAnyProgress } from '../../src/engine/board';
import type { PuzzleEntry } from '../../src/engine/types';
import { useApp } from '../../src/store/AppContext';
import { FONTS } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeContext';

type ViewMode = 'calendar' | 'list';
type FilterMode = 'all' | 'unsolved' | 'in_progress' | 'solved';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function ArchiveScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { puzzles, puzzleByDate, progressByDate } = useApp();

  const latestParts = useMemo(
    () =>
      puzzles[0]
        ? parseIsoDateParts(puzzles[0].date)
        : { year: new Date().getFullYear(), month: new Date().getMonth(), day: 1 },
    [puzzles]
  );

  const availableYears = useMemo(() => getAvailableYears(puzzles), [puzzles]);

  const [viewMode, setViewMode] = useState<ViewMode>('calendar');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [calYear, setCalYear] = useState(latestParts.year);
  const [calMonth, setCalMonth] = useState(latestParts.month);

  const monthCells = useMemo(
    () => getMonthGrid(calYear, calMonth),
    [calYear, calMonth]
  );

  const oldestParts = useMemo(
    () =>
      puzzles[puzzles.length - 1]
        ? parseIsoDateParts(puzzles[puzzles.length - 1].date)
        : latestParts,
    [puzzles, latestParts]
  );

  const canGoPrev =
    calYear > oldestParts.year ||
    (calYear === oldestParts.year && calMonth > oldestParts.month);
  const canGoNext =
    calYear < latestParts.year ||
    (calYear === latestParts.year && calMonth < latestParts.month);

  const shiftMonth = (delta: number) => {
    const dt = new Date(calYear, calMonth + delta, 1);
    setCalYear(dt.getFullYear());
    setCalMonth(dt.getMonth());
  };

  const selectYear = (year: number) => {
    setCalYear(year);
    if (year === latestParts.year && calMonth > latestParts.month) {
      setCalMonth(latestParts.month);
    } else if (year === oldestParts.year && calMonth < oldestParts.month) {
      setCalMonth(oldestParts.month);
    }
  };

  const filteredPuzzles = useMemo(() => {
    if (filterMode === 'all') return puzzles;
    return puzzles.filter((p) => {
      const prog = progressByDate[p.date];
      if (filterMode === 'solved') return Boolean(prog?.completed);
      if (filterMode === 'in_progress') {
        return Boolean(prog && !prog.completed && hasAnyProgress(prog, p));
      }
      return !prog?.completed;
    });
  }, [puzzles, progressByDate, filterMode]);

  const monthStats = useMemo(() => {
    let total = 0;
    let solved = 0;
    let inProg = 0;
    for (const cell of monthCells) {
      if (!cell.isoDate) continue;
      const p = puzzleByDate.get(cell.isoDate);
      if (!p) continue;
      total++;
      const prog = progressByDate[cell.isoDate];
      if (prog?.completed) solved++;
      else if (hasAnyProgress(prog, p)) inProg++;
    }
    return { total, solved, inProg };
  }, [monthCells, puzzleByDate, progressByDate]);

  const renderListItem = ({ item }: { item: PuzzleEntry }) => {
    const prog = progressByDate[item.date];
    const isSolved = Boolean(prog?.completed);
    const inProg = Boolean(prog && !isSolved && hasAnyProgress(prog, item));
    const fill = prog ? getFillProgress(prog.values, item.puzzle) : null;

    return (
      <Pressable
        onPress={() => router.push(`/game/${item.date}`)}
        style={({ pressed }) => [
          styles.listItem,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.itemDate, { color: colors.ink }]}>
            {formatDisplayDate(item.date, 'medium')}
          </Text>
          <Text style={[styles.itemSub, { color: colors.inkMuted }]}>
            {getDayOfWeek(item.date)} · {item.clueCount} clues
          </Text>
        </View>

        {isSolved && prog ? (
          <View style={[styles.badge, { backgroundColor: colors.successSoft }]}>
            <Check size={12} color={colors.success} strokeWidth={2.5} />
            <Text style={[styles.badgeText, { color: colors.success }]}>
              {formatTime(prog.elapsedSeconds)}
            </Text>
          </View>
        ) : inProg && prog && fill ? (
          <View style={[styles.badge, { backgroundColor: colors.accentGoldSoft }]}>
            <Clock size={11} color={colors.accentGold} strokeWidth={2.2} />
            <Text style={[styles.badgeText, { color: colors.accentGold }]}>
              {Math.round(fill.ratio * 100)}%
            </Text>
          </View>
        ) : (
          <ChevronRight size={18} color={colors.inkMuted} />
        )}
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <View style={styles.wrapper}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: colors.ink }]}>Archive</Text>
            <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
              {puzzles.length.toLocaleString()} NYT Hard Puzzles
            </Text>
          </View>

          {/* Segmented View Toggle */}
          <View
            style={[
              styles.segmented,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}
          >
            {(['calendar', 'list'] as const).map((mode) => {
              const active = viewMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setViewMode(mode)}
                  style={[
                    styles.segBtn,
                    active && { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.segText,
                      { color: active ? colors.ink : colors.inkMuted },
                    ]}
                  >
                    {mode === 'calendar' ? 'Calendar' : 'List'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {viewMode === 'calendar' ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.calendarWrap}
          >
            {/* Year Pills */}
            <View style={styles.yearRow}>
              {availableYears.map((yr) => {
                const active = yr === calYear;
                return (
                  <Pressable
                    key={yr}
                    onPress={() => selectYear(yr)}
                    style={[
                      styles.yearPill,
                      {
                        backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.yearPillText,
                        { color: active ? colors.accentContrast : colors.inkSecondary },
                      ]}
                    >
                      {yr}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Month Card */}
            <View
              style={[
                styles.calendarCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.monthHeader}>
                <Pressable
                  disabled={!canGoPrev}
                  onPress={() => shiftMonth(-1)}
                  hitSlop={10}
                  style={[styles.navArrow, { opacity: canGoPrev ? 1 : 0.25 }]}
                >
                  <View pointerEvents="none">
                    <ChevronLeft size={20} color={colors.ink} />
                  </View>
                </Pressable>
                <View style={{ alignItems: 'center' }}>
                  <Text style={[styles.monthTitle, { color: colors.ink }]}>
                    {getMonthTitle(calYear, calMonth)}
                  </Text>
                  <Text style={[styles.monthMeta, { color: colors.inkMuted }]}>
                    {monthStats.solved} / {monthStats.total} solved
                    {monthStats.inProg > 0 ? ` · ${monthStats.inProg} active` : ''}
                  </Text>
                </View>
                <Pressable
                  disabled={!canGoNext}
                  onPress={() => shiftMonth(1)}
                  hitSlop={10}
                  style={[styles.navArrow, { opacity: canGoNext ? 1 : 0.25 }]}
                >
                  <View pointerEvents="none">
                    <ChevronRight size={20} color={colors.ink} />
                  </View>
                </Pressable>
              </View>

              {/* Weekday Labels */}
              <View style={styles.weekRow}>
                {WEEKDAYS.map((wd, i) => (
                  <Text key={i} style={[styles.weekLbl, { color: colors.inkMuted }]}>
                    {wd}
                  </Text>
                ))}
              </View>

              {/* Day Cells */}
              <View style={styles.grid}>
                {monthCells.map((cell, i) => {
                  if (!cell.isoDate || cell.day === null) {
                    return <View key={i} style={styles.daySlot} />;
                  }
                  const p = puzzleByDate.get(cell.isoDate);
                  const prog = progressByDate[cell.isoDate];
                  const isSolved = Boolean(prog?.completed);
                  const inProg = Boolean(p && prog && !isSolved && hasAnyProgress(prog, p));
                  const disabled = !p;

                  return (
                    <View key={cell.isoDate} style={styles.daySlot}>
                      <Pressable
                        disabled={disabled}
                        onPress={() => router.push(`/game/${cell.isoDate}`)}
                        style={({ pressed }) => [
                          styles.dayCell,
                          {
                            backgroundColor: isSolved
                              ? colors.successSoft
                              : inProg
                                ? colors.accentGoldSoft
                                : disabled
                                  ? 'transparent'
                                  : colors.surfaceSubtle,
                            borderColor: isSolved
                              ? colors.success
                              : inProg
                                ? colors.accentGold
                                : 'transparent',
                            borderWidth: isSolved || inProg ? 1.5 : 0,
                            opacity: disabled ? 0.3 : pressed ? 0.72 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayNum,
                            {
                              color: isSolved
                                ? colors.success
                                : inProg
                                  ? colors.accentGold
                                  : colors.ink,
                            },
                          ]}
                        >
                          {cell.day}
                        </Text>
                        {isSolved ? (
                          <Check size={9} color={colors.success} strokeWidth={3} />
                        ) : inProg ? (
                          <View
                            style={[styles.dot, { backgroundColor: colors.accentGold }]}
                          />
                        ) : p ? (
                          <View
                            style={[styles.dot, { backgroundColor: colors.border }]}
                          />
                        ) : null}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Legend */}
            <View style={styles.legend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.successSoft, borderColor: colors.success }]} />
                <Text style={[styles.legendText, { color: colors.inkSecondary }]}>Solved</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.accentGoldSoft, borderColor: colors.accentGold }]} />
                <Text style={[styles.legendText, { color: colors.inkSecondary }]}>In Progress</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]} />
                <Text style={[styles.legendText, { color: colors.inkSecondary }]}>Unplayed</Text>
              </View>
            </View>
          </ScrollView>
        ) : (
          <View style={styles.listWrap}>
            {/* Filter Chips */}
            <View style={styles.filterRow}>
              {(
                [
                  ['all', 'All'],
                  ['unsolved', 'Unsolved'],
                  ['in_progress', 'In Progress'],
                  ['solved', 'Solved'],
                ] as const
              ).map(([key, label]) => {
                const active = filterMode === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setFilterMode(key)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.accent : colors.surfaceSubtle,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        { color: active ? colors.accentContrast : colors.inkSecondary },
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <FlatList
              data={filteredPuzzles}
              keyExtractor={(item) => item.date}
              renderItem={renderListItem}
              contentContainerStyle={{ paddingBottom: 28, gap: 8 }}
              initialNumToRender={20}
              windowSize={7}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
                    No puzzles match this filter yet.
                  </Text>
                </View>
              }
            />
          </View>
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    fontFamily: FONTS.serifBold,
    fontSize: 30,
  },
  subtitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
  },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    borderWidth: 1,
    gap: 2,
  },
  segBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
  },
  calendarWrap: {
    gap: 14,
    paddingBottom: 24,
  },
  yearRow: {
    flexDirection: 'row',
    gap: 8,
  },
  yearPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  yearPillText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  calendarCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navArrow: {
    padding: 6,
  },
  monthTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 21,
  },
  monthMeta: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekLbl: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.sansBold,
    fontSize: 11,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  daySlot: {
    width: '14.2857%',
    padding: 3,
    aspectRatio: 1,
  },
  dayCell: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayNum: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
  },
  legendText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
  },
  listWrap: {
    flex: 1,
    gap: 12,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  itemDate: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 17,
  },
  itemSub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 14,
  },
});

