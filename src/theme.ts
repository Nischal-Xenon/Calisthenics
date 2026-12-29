export const colors = {
  bg: '#0B0F17',
  card: '#141B29',
  cardAlt: '#1A2334',
  border: '#232E42',
  text: '#E8EEF9',
  textMuted: '#8B98AF',
  textFaint: '#5C6980',
  accent: '#22C55E',
  accentDim: '#14532D',
  danger: '#EF4444',
  dangerDim: '#3F1D1D',
  warn: '#F59E0B',
  warnDim: '#3B2A0C',
  info: '#38BDF8',
  infoDim: '#0C2A3D',
} as const;

export const tierColors: Record<string, string> = {
  easy: colors.accent,
  medium: colors.info,
  hard: colors.warn,
  elite: colors.danger,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  pill: 999,
} as const;
