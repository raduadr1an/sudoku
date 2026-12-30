import { useRouter } from 'expo-router';
import { RefreshCw, Trash2, X } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MistakeMode } from '../src/engine/types';
import { useApp } from '../src/store/AppContext';
import { FONTS } from '../src/theme/tokens';
import { useTheme } from '../src/theme/ThemeContext';

const MISTAKE_OPTIONS: { value: MistakeMode; title: string; desc: string }[] = [
  {
    value: 'conflicts',
    title: 'Conflicts Only',
    desc: 'Highlights duplicate digits in the same row, column, or box.',
  },
  {
    value: 'solution',
    title: 'Instant Solution Check',
    desc: 'Flags any digit that disagrees with the unique NYT solution immediately.',
  },
  {
    value: 'none',
    title: 'Pure (Off)',
    desc: 'No automatic error highlights while you solve.',
  },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    settings,
    updateSettings,
    syncStatus,
    triggerSync,
    clearAllProgress,
    puzzles,
  } = useApp();

  const handleResetAll = () => {
    if (Platform.OS === 'web') {
      clearAllProgress();
      return;
    }
    Alert.alert(
      'Reset All Progress',
      'This deletes all saved games, streaks, and solve times. The downloaded puzzle archive will stay intact.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reset Everything', style: 'destructive', onPress: clearAllProgress },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.ink }]}>Settings</Text>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={[
            styles.closeBtn,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}
        >
          <X size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Mistake Checking */}
        <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
          MISTAKE CHECKING
        </Text>
        <View
          style={[
            styles.cardGroup,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {MISTAKE_OPTIONS.map((opt, idx) => {
            const active = settings.mistakeMode === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => updateSettings({ mistakeMode: opt.value })}
                style={[
                  styles.optionRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.rowTitle, { color: colors.ink }]}>
                    {opt.title}
                  </Text>
                  <Text style={[styles.rowDesc, { color: colors.inkSecondary }]}>
                    {opt.desc}
                  </Text>
                </View>
                <View
                  style={[
                    styles.radio,
                    {
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? colors.accent : 'transparent',
                    },
                  ]}
                >
                  {active && (
                    <View
                      style={[
                        styles.radioDot,
                        { backgroundColor: colors.accentContrast },
                      ]}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Gameplay Toggles */}
        <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>GAMEPLAY</Text>
        <View
          style={[
            styles.cardGroup,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {[
            {
              key: 'autoRemoveCandidates' as const,
              title: 'Auto-remove pencil marks',
              desc: 'Clears placed digits from peer cells automatically.',
            },
            {
              key: 'highlightMatchingDigits' as const,
              title: 'Highlight matching digits',
              desc: 'Highlights cells with the same digit.',
            },
            {
              key: 'showRemainingCounts' as const,
              title: 'Show remaining digit counts',
              desc: 'Displays how many of each digit remain on the keypad.',
            },
            {
              key: 'showTimer' as const,
              title: 'Show timer',
              desc: 'Shows elapsed time in the game header.',
            },
            {
              key: 'hapticsEnabled' as const,
              title: 'Haptic feedback',
              desc: 'Subtle tactile feedback on taps and solves (iOS/Android).',
            },
          ].map((item, idx) => (
            <View
              key={item.key}
              style={[
                styles.toggleRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
              ]}
            >
              <View style={{ flex: 1, gap: 2, paddingRight: 10 }}>
                <Text style={[styles.rowTitle, { color: colors.ink }]}>
                  {item.title}
                </Text>
                <Text style={[styles.rowDesc, { color: colors.inkSecondary }]}>
                  {item.desc}
                </Text>
              </View>
              <Switch
                value={settings[item.key]}
                onValueChange={(val) => updateSettings({ [item.key]: val })}
                trackColor={{ false: colors.surfaceSubtle, true: colors.accent }}
                thumbColor="#FFFFFF"
              />
            </View>
          ))}
        </View>

        {/* Data & Sync */}
        <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>DATA & SYNC</Text>
        <View
          style={[
            styles.cardGroup,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => void triggerSync()}
            disabled={syncStatus === 'syncing'}
            style={styles.actionRow}
          >
            {syncStatus === 'syncing' ? (
              <ActivityIndicator size="small" color={colors.ink} />
            ) : (
              <RefreshCw size={17} color={colors.ink} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.ink }]}>
                Sync Today&apos;s NYT Puzzle
              </Text>
              <Text style={[styles.rowDesc, { color: colors.inkSecondary }]}>
                {puzzles.length.toLocaleString()} puzzles stored locally ·{' '}
                {syncStatus === 'updated'
                  ? 'New puzzle added'
                  : syncStatus === 'up_to_date'
                    ? 'Already up to date'
                    : syncStatus === 'offline'
                      ? 'Offline (using bundled archive)'
                      : syncStatus === 'syncing'
                        ? 'Checking NYT…'
                        : 'Tap to check for latest'}
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={handleResetAll}
            style={[
              styles.actionRow,
              { borderTopWidth: 1, borderTopColor: colors.border },
            ]}
          >
            <Trash2 size={17} color={colors.errorInk} />
            <Text style={[styles.rowTitle, { color: colors.errorInk }]}>
              Reset All Progress
            </Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 26,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 36,
    gap: 10,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  sectionLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 11,
    letterSpacing: 1.2,
    marginTop: 8,
    marginLeft: 2,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardGroup: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    borderWidth: 1,
    gap: 3,
  },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  rowTitle: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
  },
  rowDesc: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    lineHeight: 16,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});

