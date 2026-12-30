import { Award, CheckCircle2, Sparkles, Trophy } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatDisplayDate } from '../data/puzzles';
import { formatTime } from '../engine/board';
import { FONTS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

interface VictoryModalProps {
  visible: boolean;
  date: string;
  elapsedSeconds: number;
  hintsUsed: number;
  mistakesCount: number;
  isPersonalBest: boolean;
  onNextPuzzle: () => void;
  onViewRanks: () => void;
  onBackToArchive: () => void;
  onClose: () => void;
}

export function VictoryModal({
  visible,
  date,
  elapsedSeconds,
  hintsUsed,
  mistakesCount,
  isPersonalBest,
  onNextPuzzle,
  onViewRanks,
  onBackToArchive,
  onClose,
}: VictoryModalProps) {
  const { colors } = useTheme();
  const isClean = hintsUsed === 0 && mistakesCount === 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <ScrollView
          contentContainerStyle={styles.scrollBackdrop}
          showsVerticalScrollIndicator={false}
        >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.iconCircle, { backgroundColor: colors.accentGoldSoft }]}>
            <Award size={30} color={colors.accentGold} strokeWidth={2} />
          </View>

          <Text style={[styles.eyebrow, { color: colors.inkMuted }]}>
            NYT HARD · {formatDisplayDate(date, 'short').toUpperCase()}
          </Text>
          <Text style={[styles.title, { color: colors.ink }]}>Solved!</Text>
          <Text style={[styles.time, { color: colors.ink }]}>{formatTime(elapsedSeconds)}</Text>

          <View style={styles.badgeRow}>
            {isPersonalBest && (
              <View style={[styles.stamp, { backgroundColor: colors.accentGoldSoft }]}>
                <Sparkles size={12} color={colors.accentGold} />
                <Text style={[styles.stampText, { color: colors.accentGold }]}>PERSONAL BEST</Text>
              </View>
            )}
            {isClean && (
              <View style={[styles.stamp, { backgroundColor: colors.successSoft }]}>
                <CheckCircle2 size={12} color={colors.success} />
                <Text style={[styles.stampText, { color: colors.success }]}>CLEAN SOLVE</Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.metrics,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}
          >
            <View style={styles.metricItem}>
              <Text style={[styles.metricValue, { color: colors.ink }]}>{hintsUsed}</Text>
              <Text style={[styles.metricLabel, { color: colors.inkMuted }]}>Hints</Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.metricItem}>
              <Text style={[styles.metricValue, { color: colors.ink }]}>{mistakesCount}</Text>
              <Text style={[styles.metricLabel, { color: colors.inkMuted }]}>Mistakes</Text>
            </View>
          </View>

          <Pressable
            onPress={onNextPuzzle}
            style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.accentContrast }]}>
              Next Unsolved Hard
            </Text>
          </Pressable>

          <Pressable
            onPress={onViewRanks}
            style={[
              styles.ranksBtn,
              { backgroundColor: colors.accentGoldSoft, borderColor: colors.accentGold },
            ]}
          >
            <Trophy size={15} color={colors.accentGold} strokeWidth={2.2} />
            <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
              View Daily Ranks
            </Text>
          </Pressable>

          <Pressable
            onPress={onBackToArchive}
            style={[styles.secondaryBtn, { borderColor: colors.border }]}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>Back to Archive</Text>
          </Pressable>

          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={[styles.closeLink, { color: colors.inkMuted }]}>View Completed Board</Text>
          </Pressable>
        </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  scrollBackdrop: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  eyebrow: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  title: {
    fontFamily: FONTS.serifBold,
    fontSize: 32,
  },
  time: {
    fontFamily: FONTS.sansBold,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 6,
  },
  stamp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stampText: {
    fontFamily: FONTS.sansBold,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  metrics: {
    flexDirection: 'row',
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    marginVertical: 8,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  divider: {
    width: 1,
  },
  metricValue: {
    fontFamily: FONTS.sansBold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
  },
  primaryBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
  },
  ranksBtn: {
    flexDirection: 'row',
    gap: 6,
    width: '100%',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
  },
  closeLink: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    marginTop: 6,
  },
});

