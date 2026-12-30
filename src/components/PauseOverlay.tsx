import { Play, RotateCcw } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatTime } from '../engine/board';
import { FONTS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

interface PauseOverlayProps {
  boardSize: number;
  elapsedSeconds: number;
  onResume: () => void;
  onRestart: () => void;
}

export function PauseOverlay({
  boardSize,
  elapsedSeconds,
  onResume,
  onRestart,
}: PauseOverlayProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          width: boardSize + 6,
          height: boardSize + 6,
          backgroundColor: colors.surface,
          borderColor: colors.boardOuterBorder,
        },
      ]}
    >
      <Text style={[styles.eyebrow, { color: colors.inkMuted }]}>PAUSED</Text>
      <Text style={[styles.time, { color: colors.ink }]}>{formatTime(elapsedSeconds)}</Text>
      <Text style={[styles.sub, { color: colors.inkSecondary }]}>
        The board is hidden while your timer is paused.
      </Text>

      <Pressable
        onPress={onResume}
        style={[styles.resumeBtn, { backgroundColor: colors.accent }]}
      >
        <Play size={16} color={colors.accentContrast} fill={colors.accentContrast} />
        <Text style={[styles.resumeText, { color: colors.accentContrast }]}>Resume</Text>
      </Pressable>

      <Pressable onPress={onRestart} style={styles.restartBtn}>
        <RotateCcw size={14} color={colors.inkSecondary} />
        <Text style={[styles.restartText, { color: colors.inkSecondary }]}>Restart Puzzle</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 3,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  eyebrow: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.8,
  },
  time: {
    fontFamily: FONTS.serifBold,
    fontSize: 40,
    fontVariant: ['tabular-nums'],
  },
  sub: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 8,
  },
  resumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 999,
  },
  resumeText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
  },
  restartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 4,
  },
  restartText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
  },
});

