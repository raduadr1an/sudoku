import { AlertTriangle, Check, ChevronRight, Lightbulb, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { HintResult } from '../engine/types';
import { FONTS } from '../theme/tokens';
import { useTheme } from '../theme/ThemeContext';

interface HintPanelProps {
  hint: HintResult;
  step: 1 | 2;
  onExplain: () => void;
  onApply: () => void;
  onDismiss: () => void;
}

export function HintPanel({ hint, step, onExplain, onApply, onDismiss }: HintPanelProps) {
  const { colors } = useTheme();
  const isMistake = hint.category === 'mistake';

  const applyLabel = isMistake
    ? hint.technique === 'Candidate Warning'
      ? 'Refresh Notes'
      : 'Clear Mistakes'
    : hint.category === 'placement' && hint.placement
      ? `Place ${hint.placement.digit}`
      : 'Apply Eliminations';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: isMistake ? colors.errorInk : colors.border,
          borderLeftColor: isMistake ? colors.errorInk : colors.accentGold,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.titleRow}>
          {isMistake ? (
            <AlertTriangle size={15} color={colors.errorInk} strokeWidth={2.2} />
          ) : (
            <Lightbulb size={15} color={colors.accentGold} strokeWidth={2.2} />
          )}
          <Text
            style={[
              styles.technique,
              { color: isMistake ? colors.errorInk : colors.ink },
            ]}
          >
            {hint.technique}
          </Text>
          <View style={[styles.stepPill, { backgroundColor: colors.surfaceSubtle }]}>
            <Text style={[styles.stepText, { color: colors.inkMuted }]}>
              {step === 1 ? 'NUDGE' : 'EXPLAIN'}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={onDismiss}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Dismiss hint"
        >
          <View pointerEvents="none">
            <X size={16} color={colors.inkMuted} />
          </View>
        </Pressable>
      </View>

      <Text style={[styles.body, { color: colors.inkSecondary }]}>
        {step === 1 ? hint.nudgeText : hint.explanationText}
      </Text>

      <View style={styles.actions}>
        {step === 1 ? (
          <Pressable
            onPress={onExplain}
            style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.accentContrast }]}>
              Explain Why
            </Text>
            <ChevronRight size={14} color={colors.accentContrast} />
          </Pressable>
        ) : (
          <Pressable
            onPress={onApply}
            style={[
              styles.primaryBtn,
              { backgroundColor: isMistake ? colors.errorInk : colors.success },
            ]}
          >
            <Check size={14} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={[styles.primaryBtnText, { color: '#FFFFFF' }]}>{applyLabel}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 448,
    alignSelf: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderLeftWidth: 3,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 7,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  technique: {
    fontFamily: FONTS.sansBold,
    fontSize: 13,
  },
  stepPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stepText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 9,
    letterSpacing: 0.6,
  },
  body: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  primaryBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
  },
});

