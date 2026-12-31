import { Platform } from 'react-native';

export const COLORS = {
  // Luminous modern emerald-teal primary
  primary: '#0F766E',
  primaryDark: '#0A4F4A',
  primaryLight: '#E6F7F4',
  primaryMuted: '#A7DFD7',
  mint: '#10B981',
  mintGlow: '#34D399',
  mintSoft: '#E7FAF2',

  // Deep obsidian-emerald hero surfaces
  obsidian: '#0B1F1E',
  obsidianSoft: '#123331',
  obsidianCard: '#153A37',

  // Secondary emerald
  emerald: '#059669',
  emeraldLight: '#E8FBF3',

  // Surfaces & canvas
  background: '#F3F6F4',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF1EF',
  surfaceWarm: '#FCF8F2',
  glass: 'rgba(255, 255, 255, 0.88)',
  glassDark: 'rgba(255, 255, 255, 0.12)',

  // Typography (crisp slate-charcoal)
  textPrimary: '#0F1C1B',
  textSecondary: '#4E6260',
  textMuted: '#7E918F',
  textInverse: '#FFFFFF',
  textOnDarkMuted: 'rgba(255, 255, 255, 0.72)',

  // Subtle hairline borders
  border: 'rgba(15, 38, 36, 0.07)',
  borderStrong: 'rgba(15, 38, 36, 0.13)',

  // Expressive accents
  amber: '#D97706',
  amberLight: '#FEF6E7',
  amberBorder: '#F7DAA1',

  coral: '#E11D48',
  coralLight: '#FFF1F3',
  coralBorder: '#FECDD6',

  info: '#0284C7',
  infoLight: '#ECF6FE',
  infoBorder: '#B9E0FA',

  violet: '#6D28D9',
  violetLight: '#F4F0FE',

  overlay: 'rgba(7, 22, 21, 0.56)',
} as const;

export const GRADIENTS = {
  heroDark: ['#071E1D', '#0D3B37', '#0F5C55'] as const,
  heroTeal: ['#0B5D56', '#0F766E', '#149B8E'] as const,
  heroEmerald: ['#065F46', '#059669', '#10B981'] as const,
  heroAmber: ['#92400E', '#D97706', '#F59E0B'] as const,
  heroCoral: ['#9F1239', '#E11D48', '#F43F5E'] as const,
  heroInfo: ['#0C4A6E', '#0284C7', '#0EA5E9'] as const,
  primaryBtn: ['#0F766E', '#0D9488'] as const,
  emeraldBtn: ['#059669', '#10B981'] as const,
  studioBg: ['#061313', '#0B2322', '#0E2D2B'] as const,
  cardSheen: ['#FFFFFF', '#F7FBFA'] as const,
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const SHADOWS = {
  card: Platform.select({
    ios: {
      shadowColor: '#072220',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.06,
      shadowRadius: 20,
    },
    android: {
      elevation: 3,
    },
    default: {
      shadowColor: '#072220',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.06,
      shadowRadius: 20,
    },
  }),
  floating: Platform.select({
    ios: {
      shadowColor: '#051A18',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.16,
      shadowRadius: 26,
    },
    android: {
      elevation: 8,
    },
    default: {
      shadowColor: '#051A18',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.16,
      shadowRadius: 26,
    },
  }),
  soft: Platform.select({
    ios: {
      shadowColor: '#072220',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.05,
      shadowRadius: 10,
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#072220',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.05,
      shadowRadius: 10,
    },
  }),
};

export const TYPE = {
  kicker: { fontSize: 11, fontWeight: '700' as const, letterSpacing: 0.6 },
  meta: { fontSize: 12, fontWeight: '500' as const, lineHeight: 17 },
  body: { fontSize: 14, fontWeight: '500' as const, lineHeight: 20 },
  bodyStrong: { fontSize: 14, fontWeight: '700' as const, lineHeight: 20 },
  heading: { fontSize: 16, fontWeight: '800' as const, letterSpacing: -0.2 },
  title: { fontSize: 20, fontWeight: '800' as const, letterSpacing: -0.4 },
  display: { fontSize: 24, fontWeight: '800' as const, letterSpacing: -0.6 },
} as const;

export const scaleFont = (size: number, isParentMode: boolean): number => {
  if (!isParentMode) return size;
  return Math.round(size * 1.13);
};
