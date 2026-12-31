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

  // Signature Forest-Teal Glass palette (synced with FamlyNest video visual identity)
  forestCanvas: '#072421',
  forestCard: '#0B3B36',
  forestInner: '#124E47',
  forestDarkGlass: 'rgba(6, 26, 24, 0.58)',
  forestBorder: 'rgba(110, 231, 183, 0.28)',
  forestBorderStrong: 'rgba(110, 231, 183, 0.48)',
  forestMintText: '#A7F3D0',
  forestKicker: '#6EE7B7',
  forestSoftText: '#D1FAE5',
  forestGoldText: '#FDE68A',
  forestGoldBg: 'rgba(180, 83, 9, 0.26)',
  forestGoldBorder: 'rgba(251, 191, 36, 0.50)',
  forestEmeraldBg: 'rgba(16, 185, 129, 0.20)',
  forestEmeraldBorder: '#34D399',
  forestRoseBg: 'rgba(185, 28, 28, 0.28)',
  forestRoseBorder: 'rgba(252, 165, 165, 0.52)',
  forestRoseText: '#FCA5A5',
  forestSkyBg: 'rgba(14, 165, 233, 0.20)',
  forestSkyBorder: 'rgba(125, 211, 252, 0.45)',
  forestSkyText: '#BAE6FD',

  // Secondary emerald
  emerald: '#059669',
  emeraldLight: '#E8FBF3',

  // Surfaces & canvas (Glossy, Sleek & Trendy Light Porcelain-Mint)
  background: '#F4F8F7',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF3F1',
  surfaceWarm: '#FCF9F2',
  cardBorder: 'rgba(15, 118, 110, 0.10)',
  pillBorder: 'rgba(15, 118, 110, 0.14)',
  specularTop: 'rgba(255, 255, 255, 0.96)',
  ivoryGoldBg: '#FFFDF4',
  ivoryGoldBorder: '#F7DF9A',
  ivoryGoldText: '#92400E',
  railEmerald: '#0D9488',
  railSky: '#0284C7',
  railAmber: '#D97706',
  railViolet: '#7C3AED',
  railRose: '#E11D48',
  glass: 'rgba(255, 255, 255, 0.90)',
  glassDark: 'rgba(255, 255, 255, 0.12)',

  // Typography (crisp slate-charcoal)
  textPrimary: '#0B1F1E',
  textSecondary: '#475D5B',
  textMuted: '#728886',
  textInverse: '#FFFFFF',
  textOnDarkMuted: 'rgba(255, 255, 255, 0.72)',

  // Subtle luminous borders
  border: 'rgba(15, 118, 110, 0.08)',
  borderStrong: 'rgba(15, 118, 110, 0.15)',

  // Expressive accents
  amber: '#D97706',
  amberLight: '#FFF9EB',
  amberBorder: '#F7DAA1',

  coral: '#E11D48',
  coralLight: '#FFF1F4',
  coralBorder: '#FECDD6',

  info: '#0284C7',
  infoLight: '#EEF7FE',
  infoBorder: '#B9E0FA',

  violet: '#6D28D9',
  violetLight: '#F4F0FE',

  overlay: 'rgba(7, 22, 21, 0.50)',
} as const;

export const GRADIENTS = {
  ambientCanvas: ['#E7F4EF', '#F2F8F6', '#F7FAF9'] as const,
  glossWhite: ['#FFFFFF', '#F6FBFA'] as const,
  glossMint: ['#F2FBF7', '#FFFFFF'] as const,
  glossHeader: ['#ECF8F4', '#F8FCFB'] as const,
  glossGold: ['#FFFBEF', '#FFF7DF'] as const,
  glossAmber: ['#FFFBEB', '#FFF3D1'] as const,
  glossTealBtn: ['#115E59', '#0F766E', '#0D9488'] as const,
  glossRose: ['#BE123C', '#E11D48'] as const,
  heroDark: ['#071E1D', '#0D3B37', '#0F5C55'] as const,
  forestGlass: ['#072A27', '#0B3B36', '#115048'] as const,
  forestGlassRose: ['#1B2028', '#153735', '#0B3B36'] as const,
  heroTeal: ['#0B5D56', '#0F766E', '#149B8E'] as const,
  heroEmerald: ['#065F46', '#059669', '#10B981'] as const,
  heroAmber: ['#92400E', '#D97706', '#F59E0B'] as const,
  heroCoral: ['#9F1239', '#E11D48', '#F43F5E'] as const,
  heroInfo: ['#0C4A6E', '#0284C7', '#0EA5E9'] as const,
  primaryBtn: ['#0F766E', '#0D9488'] as const,
  emeraldBtn: ['#059669', '#10B981'] as const,
  studioBg: ['#061313', '#0B2322', '#0E2D2B'] as const,
  cardSheen: ['#FFFFFF', '#F5FBF9'] as const,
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
