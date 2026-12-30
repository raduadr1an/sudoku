export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceSubtle: string;
  border: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  boardOuterBorder: string;
  gridThin: string;
  gridBold: string;
  playerDigit: string;
  givenDigit: string;
  candidateText: string;
  candidateHighlight: string;
  cellGiven: string;
  cellSelected: string;
  cellPeer: string;
  cellPeerGiven: string;
  cellSameDigit: string;
  cellErrorBg: string;
  errorInk: string;
  hintFocusBg: string;
  hintCauseBg: string;
  hintTargetBg: string;
  hintTargetBorder: string;
  hintElimInk: string;
  accent: string;
  accentContrast: string;
  accentGold: string;
  accentGoldSoft: string;
  success: string;
  successSoft: string;
  overlay: string;
  tabBarBg: string;
}

export const THEME_COLORS: ThemeColors = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceSubtle: '#F4F4F4',
  border: '#D5D5D5',
  ink: '#121212',
  inkSecondary: '#5A5A5A',
  inkMuted: '#828282',
  boardOuterBorder: '#121212',
  gridThin: '#ACACAC',
  gridBold: '#979797',
  playerDigit: '#121212',
  givenDigit: '#121212',
  candidateText: '#5A5A5A',
  candidateHighlight: '#121212',
  cellGiven: '#DFDFDF',
  cellSelected: '#D48200',
  cellPeer: '#F9EAC2',
  cellPeerGiven: '#D3C6AF',
  cellSameDigit: '#E69100',
  cellErrorBg: '#FDECEC',
  errorInk: '#C62828',
  hintFocusBg: '#F9EAC2',
  hintCauseBg: '#F2D28B',
  hintTargetBg: '#FBE3A4',
  hintTargetBorder: '#D48200',
  hintElimInk: '#C62828',
  accent: '#121212',
  accentContrast: '#FFFFFF',
  accentGold: '#D48200',
  accentGoldSoft: '#F9EAC2',
  success: '#2E7D32',
  successSoft: '#E8F5E9',
  overlay: 'rgba(18, 18, 18, 0.45)',
  tabBarBg: '#FFFFFF',
};

export const LIGHT_COLORS: ThemeColors = THEME_COLORS;

export const FONTS = {
  serifBold: 'Newsreader_700Bold',
  serifSemiBold: 'Newsreader_600SemiBold',
  sansRegular: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
} as const;
