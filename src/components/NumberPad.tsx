import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DIGITS } from '../engine/geometry';
import type { Digit } from '../engine/types';
import { FONTS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

interface NumberPadProps {
  remainingCounts: Record<Digit, number>;
  showRemainingCounts: boolean;
  notesMode: boolean;
  layout?: 'row' | 'grid';
  disabled?: boolean;
  onPressDigit: (digit: Digit) => void;
}

const GRID_ROWS: readonly (readonly Digit[])[] = [
  [1, 2, 3],
  [4, 5, 6],
  [7, 8, 9],
];

export function NumberPad({
  remainingCounts,
  showRemainingCounts,
  notesMode,
  layout = 'row',
  disabled,
  onPressDigit,
}: NumberPadProps) {
  const { colors } = useTheme();

  const renderKey = (digit: Digit) => {
    const remaining = remainingCounts[digit];
    const isDone = remaining === 0;
    const isGrid = layout === 'grid';
    return (
      <Pressable
        key={digit}
        disabled={disabled}
        onPress={() => onPressDigit(digit)}
        accessibilityRole="button"
        accessibilityLabel={`Enter ${digit}${notesMode ? ' as note' : ''}, ${remaining} remaining`}
        style={({ pressed }) => [
          isGrid ? styles.gridKey : styles.key,
          {
            backgroundColor: pressed
              ? colors.surfaceSubtle
              : notesMode
                ? colors.surfaceSubtle
                : colors.surface,
            borderColor: notesMode ? colors.gridBold : colors.border,
            opacity: isDone && !notesMode ? 0.35 : disabled ? 0.5 : 1,
          },
        ]}
      >
        <Text
          style={[
            styles.digit,
            {
              fontSize: isGrid ? 21 : 22,
              color: notesMode ? colors.inkSecondary : colors.ink,
            },
          ]}
        >
          {digit}
        </Text>
        {showRemainingCounts && (
          <Text style={[styles.count, { color: colors.inkMuted }]}>{remaining}</Text>
        )}
      </Pressable>
    );
  };

  if (layout === 'grid') {
    return (
      <View style={styles.gridContainer}>
        {GRID_ROWS.map((row, rowIdx) => (
          <View key={rowIdx} style={styles.gridRow}>
            {row.map(renderKey)}
          </View>
        ))}
      </View>
    );
  }

  return <View style={styles.container}>{DIGITS.map(renderKey)}</View>;
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 5,
    width: '100%',
    maxWidth: 448,
    alignSelf: 'center',
  },
  gridContainer: {
    width: '100%',
    gap: 6,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 6,
  },
  key: {
    flex: 1,
    aspectRatio: 0.72,
    maxHeight: 64,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridKey: {
    flex: 1,
    minHeight: 44,
    maxHeight: 58,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  count: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
});
