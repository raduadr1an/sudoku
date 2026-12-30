import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

export const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://hkdxkjdoxffddqqicqua.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_FMkr7Dqy1eMuU2aJcDaPaw_b-rOJqQN';

const PRODUCTION_REDIRECT_URL = 'https://raduadr1an.github.io/sudoku/';

export function getEmailRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    const basePath = window.location.pathname.startsWith('/sudoku') ? '/sudoku/' : '/';
    return `${window.location.origin}${basePath}`;
  }
  return PRODUCTION_REDIRECT_URL;
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // Consume #access_token / PKCE callback params on web/PWA while leaving native routing intact
    detectSessionInUrl: Platform.OS === 'web',
  },
});

