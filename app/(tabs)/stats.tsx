import { useRouter } from 'expo-router';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Hourglass,
  Trophy,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatDisplayDate } from '../../src/data/puzzles';
import { formatTime } from '../../src/engine/board';
import { computeStats } from '../../src/engine/stats';
import { useApp } from '../../src/store/AppContext';
import { FONTS } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeContext';

export default function StatsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { puzzles, puzzleByDate, progressByDate } = useApp();

  const stats = useMemo(
    () => computeStats(progressByDate, puzzles.length, undefined, puzzleByDate),
    [progressByDate, puzzles.length, puzzleByDate]
  );

  const maxBucketCount = Math.max(
    1,
    ...stats.timeDistribution.map((b) => b.count)
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.ink }]}>Stats</Text>
          <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
            Your NYT Hard solving record
          </Text>
        </View>

        {/* Hero Progress Card */}
        <View
          style={[
            styles.heroCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.heroTop}>
            <Text style={[styles.heroLabel, { color: colors.inkMuted }]}>
              ARCHIVE PROGRESS
            </Text>
            <Text style={[styles.heroPct, { color: colors.inkSecondary }]}>
              {(stats.completionRate * 100).toFixed(1)}%
            </Text>
          </View>
          <Text style={[styles.heroValue, { color: colors.ink }]}>
            {stats.totalSolved}{' '}
            <Text style={[styles.heroTotal, { color: colors.inkMuted }]}>
              / {stats.totalArchiveCount.toLocaleString()}
            </Text>
          </Text>
          <View style={[styles.track, { backgroundColor: colors.surfaceSubtle }]}>
            <View
              style={[
                styles.trackFill,
                {
                  width: `${Math.min(100, Math.max(stats.totalSolved > 0 ? 2 : 0, stats.completionRate * 100))}%`,
                  backgroundColor: colors.accent,
                },
              ]}
            />
          </View>
        </View>

        {/* 2x3 KPI Grid */}
        <View style={styles.kpiGrid}>
          {[
            {
              label: 'Current Streak',
              value: `${stats.currentStreak}d`,
              icon: <Flame size={16} color={colors.accentGold} strokeWidth={2} />,
            },
            {
              label: 'Best Streak',
              value: `${stats.longestStreak}d`,
              icon: <Award size={16} color={colors.accentGold} strokeWidth={2} />,
            },
            {
              label: 'Personal Best',
              value:
                stats.bestTimeSeconds !== null ? formatTime(stats.bestTimeSeconds) : '—',
              icon: <Trophy size={16} color={colors.playerDigit} strokeWidth={2} />,
            },
            {
              label: 'Average Time',
              value:
                stats.averageTimeSeconds !== null
                  ? formatTime(stats.averageTimeSeconds)
                  : '—',
              icon: <Clock size={16} color={colors.inkSecondary} strokeWidth={2} />,
            },
            {
              label: 'Clean Solves',
              value: String(stats.cleanSolves),
              icon: <CheckCircle2 size={16} color={colors.success} strokeWidth={2} />,
            },
            {
              label: 'In Progress',
              value: String(stats.totalInProgress),
              icon: <Hourglass size={16} color={colors.inkMuted} strokeWidth={2} />,
            },
          ].map((item) => (
            <View
              key={item.label}
              style={[
                styles.kpiCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {item.icon}
              <Text style={[styles.kpiVal, { color: colors.ink }]}>{item.value}</Text>
              <Text style={[styles.kpiLbl, { color: colors.inkMuted }]}>{item.label}</Text>
            </View>
          ))}
        </View>

        {/* Time Distribution Chart */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.ink }]}>
            Solve-Time Distribution
          </Text>
          <View style={styles.chart}>
            {stats.timeDistribution.map((bucket) => {
              const pct = (bucket.count / maxBucketCount) * 100;
              return (
                <View key={bucket.label} style={styles.barRow}>
                  <Text style={[styles.barLabel, { color: colors.inkSecondary }]}>
                    {bucket.label}
                  </Text>
                  <View
                    style={[styles.barTrack, { backgroundColor: colors.surfaceSubtle }]}
                  >
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${bucket.count > 0 ? Math.max(6, pct) : 0}%`,
                          backgroundColor: colors.playerDigit,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barCount, { color: colors.inkMuted }]}>
                    {bucket.count}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Recent Solves */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.ink }]}>Recent Solves</Text>
          {stats.recentSolves.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.inkMuted }]}>
              Finish your first NYT Hard puzzle to see your solve history here.
            </Text>
          ) : (
            <View style={{ gap: 2 }}>
              {stats.recentSolves.map((s, idx) => (
                <Pressable
                  key={s.date}
                  onPress={() => router.push(`/game/${s.date}`)}
                  style={[
                    styles.recentRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.recentDate, { color: colors.ink }]}>
                      {formatDisplayDate(s.date, 'medium')}
                    </Text>
                    <Text style={[styles.recentMeta, { color: colors.inkMuted }]}>
                      {s.clean
                        ? 'Clean solve · 0 hints, 0 mistakes'
                        : `${s.hintsUsed} hint${s.hintsUsed === 1 ? '' : 's'} · ${s.mistakesCount} mistake${s.mistakesCount === 1 ? '' : 's'}`}
                    </Text>
                  </View>
                  <Text style={[styles.recentTime, { color: colors.ink }]}>
                    {formatTime(s.elapsedSeconds)}
                  </Text>
                  <ChevronRight size={16} color={colors.inkMuted} />
                </Pressable>
              ))}
            </View>
          )}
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
    paddingTop: 10,
    paddingBottom: 32,
    gap: 14,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    marginBottom: 2,
  },
  title: {
    fontFamily: FONTS.serifBold,
    fontSize: 30,
  },
  subtitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
  },
  heroCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 8,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
  },
  heroPct: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  heroValue: {
    fontFamily: FONTS.serifBold,
    fontSize: 36,
    fontVariant: ['tabular-nums'],
  },
  heroTotal: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 22,
  },
  track: {
    height: 8,
    borderRadius: 99,
    overflow: 'hidden',
    marginTop: 4,
  },
  trackFill: {
    height: '100%',
    borderRadius: 99,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.2%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 4,
  },
  kpiVal: {
    fontFamily: FONTS.sansBold,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  kpiLbl: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 19,
  },
  chart: {
    gap: 10,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  barLabel: {
    width: 52,
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    flex: 1,
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 6,
  },
  barCount: {
    width: 24,
    textAlign: 'right',
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  emptyText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 19,
  },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    gap: 8,
  },
  recentDate: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
  },
  recentMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  recentTime: {
    fontFamily: FONTS.sansBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});

