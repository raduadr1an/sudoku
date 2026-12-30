import { useRouter } from 'expo-router';
import { CheckCircle2, X } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../src/store/AppContext';
import { FONTS } from '../src/theme/tokens';
import { useTheme } from '../src/theme/ThemeContext';

type Mode = 'signin' | 'signup';

export default function AuthScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { signIn, signUp, resendConfirmation } = useApp();

  const [mode, setMode] = useState<Mode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmEmailSent, setConfirmEmailSent] = useState(false);

  const handleResendConfirmation = async () => {
    setResendMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setResendMsg('Please enter a valid email address first.');
      return;
    }
    setResending(true);
    try {
      const res = await resendConfirmation(trimmedEmail);
      setResendMsg(res.error ?? 'Confirmation email resent. Check your inbox.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    setResendMsg(null);
    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();

    if (mode === 'signup' && (trimmedName.length < 1 || trimmedName.length > 32)) {
      setErrorMsg('Please enter a display name (1–32 characters).');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signIn(trimmedEmail, password);
        if (res.error) {
          setErrorMsg(res.error);
          return;
        }
        if (router.canGoBack()) router.back();
        else router.replace('/');
      } else {
        const res = await signUp(trimmedEmail, password, trimmedName);
        if (res.error) {
          setErrorMsg(res.error);
          return;
        }
        if (res.needsEmailConfirmation) {
          setConfirmEmailSent(true);
          return;
        }
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.ink }]}>
          {mode === 'signin' ? 'Sign In' : 'Create Account'}
        </Text>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          hitSlop={10}
          style={({ pressed }) => [
            styles.closeBtn,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <View pointerEvents="none">
            <X size={18} color={colors.ink} />
          </View>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {confirmEmailSent ? (
            <View
              style={[
                styles.confirmCard,
                { backgroundColor: colors.successSoft, borderColor: colors.success },
              ]}
            >
              <CheckCircle2 size={28} color={colors.success} strokeWidth={2} />
              <Text style={[styles.confirmTitle, { color: colors.ink }]}>
                Check your email
              </Text>
              <Text style={[styles.confirmBody, { color: colors.inkSecondary }]}>
                We sent a confirmation link to {email.trim()}. Once confirmed, come back
                and sign in to sync your puzzles and join the Daily Leaderboard.
              </Text>
              <Pressable
                onPress={() => {
                  setConfirmEmailSent(false);
                  setResendMsg(null);
                  setMode('signin');
                }}
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.accentContrast }]}>
                  Back to Sign In
                </Text>
              </Pressable>
              <Pressable
                disabled={resending}
                onPress={() => void handleResendConfirmation()}
                style={[styles.resendBtn, { opacity: resending ? 0.6 : 1 }]}
              >
                <Text style={[styles.resendBtnText, { color: colors.inkSecondary }]}>
                  {resending ? 'Sending…' : 'Resend confirmation email'}
                </Text>
              </Pressable>
              {resendMsg ? (
                <Text
                  style={[
                    styles.resendFeedback,
                    {
                      color: resendMsg.includes('resent')
                        ? colors.success
                        : colors.errorInk,
                    },
                  ]}
                >
                  {resendMsg}
                </Text>
              ) : null}
            </View>
          ) : (
            <>
              {/* Mode Toggle */}
              <View
                style={[
                  styles.segmented,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                ]}
              >
                {(
                  [
                    ['signin', 'Sign In'],
                    ['signup', 'Create Account'],
                  ] as const
                ).map(([value, label]) => {
                  const active = mode === value;
                  return (
                    <Pressable
                      key={value}
                      onPress={() => {
                        setMode(value);
                        setErrorMsg(null);
                      }}
                      style={[
                        styles.segBtn,
                        active && {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segText,
                          { color: active ? colors.ink : colors.inkMuted },
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View
                style={[
                  styles.formCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {mode === 'signup' && (
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: colors.inkSecondary }]}>
                      Display Name
                    </Text>
                    <TextInput
                      value={displayName}
                      onChangeText={setDisplayName}
                      placeholder="Shown on Daily Leaderboard"
                      placeholderTextColor={colors.inkMuted}
                      maxLength={32}
                      autoCapitalize="words"
                      autoCorrect={false}
                      style={[
                        styles.input,
                        {
                          color: colors.ink,
                          borderColor: colors.border,
                          backgroundColor: colors.surfaceSubtle,
                        },
                      ]}
                    />
                  </View>
                )}

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.inkSecondary }]}>Email</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    placeholderTextColor={colors.inkMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[
                      styles.input,
                      {
                        color: colors.ink,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.inkSecondary }]}>
                    Password
                  </Text>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="At least 6 characters"
                    placeholderTextColor={colors.inkMuted}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    onSubmitEditing={() => void handleSubmit()}
                    style={[
                      styles.input,
                      {
                        color: colors.ink,
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}
                  />
                </View>

                {errorMsg ? (
                  <View
                    style={[
                      styles.errorBox,
                      {
                        backgroundColor: colors.cellErrorBg,
                        borderColor: colors.errorInk,
                      },
                    ]}
                  >
                    <Text style={[styles.errorText, { color: colors.errorInk }]}>
                      {errorMsg}
                    </Text>
                    {mode === 'signin' && errorMsg.toLowerCase().includes('confirm') ? (
                      <Pressable
                        disabled={resending}
                        onPress={() => void handleResendConfirmation()}
                        style={{ marginTop: 6, opacity: resending ? 0.6 : 1 }}
                      >
                        <Text
                          style={[
                            styles.resendBtnText,
                            { color: colors.ink, textAlign: 'left' },
                          ]}
                        >
                          {resending ? 'Sending…' : 'Resend confirmation email'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                {!confirmEmailSent && resendMsg ? (
                  <Text
                    style={[
                      styles.resendFeedback,
                      {
                        color: resendMsg.includes('resent')
                          ? colors.success
                          : colors.errorInk,
                      },
                    ]}
                  >
                    {resendMsg}
                  </Text>
                ) : null}

                <Pressable
                  disabled={submitting}
                  onPress={() => void handleSubmit()}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: colors.accent,
                      opacity: submitting ? 0.65 : 1,
                    },
                  ]}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color={colors.accentContrast} />
                  ) : (
                    <Text style={[styles.primaryBtnText, { color: colors.accentContrast }]}>
                      {mode === 'signin' ? 'Sign In' : 'Create Account'}
                    </Text>
                  )}
                </Pressable>
              </View>

              <Text style={[styles.footerNote, { color: colors.inkMuted }]}>
                Optional — you can always play offline as a Guest. Signing in syncs your
                boards, stats, and lets you post times to the Daily Leaderboard.
              </Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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
    paddingTop: 22,
    paddingBottom: 36,
    gap: 16,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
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
    paddingVertical: 9,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 13,
  },
  formCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  field: {
    gap: 6,
  },
  label: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
  },
  errorBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    lineHeight: 17,
  },
  primaryBtn: {
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    width: '100%',
  },
  primaryBtnText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 15,
  },
  resendBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  resendBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
  resendFeedback: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    textAlign: 'center',
  },
  footerNote: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  confirmCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  confirmTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 24,
  },
  confirmBody: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 6,
  },
});

