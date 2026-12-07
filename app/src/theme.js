// Token desain PahamIn. Bahasa visual diambil dari "Nexus Analytics Dashboard":
// latar hitam, panel slate transparan bersarang, Inter + JetBrains Mono, radius 14.
// Layar tidak boleh memakai nilai warna/ukuran mentah; semuanya lewat token ini.

const slate = (a) => `rgba(148,163,184,${a})`;
const line = (a) => `rgba(203,213,225,${a})`;

export const colors = {
  bg: '#000000',
  text: '#FFFFFF',
  textSecondary: '#A1A1AA', // kontras 8.3:1 di atas hitam
  textMuted: '#8B8B94', // kontras ~6:1, untuk metadata dan placeholder
  accent: '#94A3B8', // slate, aksen dan warna sekunder
  accentStrong: '#CBD5E1',

  // Permukaan = tint slate transparan di atas hitam. Tiap tingkat bersarang naik satu opasitas.
  surface: slate(0.06),
  surfaceNested: slate(0.1),
  surfaceRaised: slate(0.14),
  surfacePressed: slate(0.18),

  border: line(0.14),
  borderStrong: line(0.22),
  borderFocus: '#94A3B8',

  // Tombol utama: putih di atas hitam (fokus visual tunggal per layar).
  primary: '#FFFFFF',
  onPrimary: '#000000',

  // Status
  success: '#4ADE80',
  successSoft: 'rgba(74,222,128,0.10)',
  successBorder: 'rgba(74,222,128,0.32)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251,191,36,0.10)',
  warningBorder: 'rgba(251,191,36,0.32)',
  danger: '#F87171',
  dangerSoft: 'rgba(248,113,113,0.10)',
  dangerBorder: 'rgba(248,113,113,0.32)',
  neutral: '#94A3B8',
  neutralSoft: slate(0.1),
  neutralBorder: line(0.22),

  glow: 'rgba(148,163,184,0.16)',
  transparent: 'transparent',
};

// Nada status dipakai bersama oleh StatusPill, ErrorBanner, AttemptDots, dsb.
export const tones = {
  success: { fg: colors.success, bg: colors.successSoft, border: colors.successBorder },
  warning: { fg: colors.warning, bg: colors.warningSoft, border: colors.warningBorder },
  danger: { fg: colors.danger, bg: colors.dangerSoft, border: colors.dangerBorder },
  neutral: { fg: colors.neutral, bg: colors.neutralSoft, border: colors.neutralBorder },
  info: { fg: colors.accentStrong, bg: colors.surfaceNested, border: colors.borderStrong },
};

// Nama keluarga font sesuai kunci yang dimuat di App.js (useFonts).
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_600SemiBold',
};

export const type = {
  display: { fontFamily: fonts.medium, fontSize: 34, lineHeight: 38, letterSpacing: -0.6, color: colors.text },
  title: { fontFamily: fonts.medium, fontSize: 24, lineHeight: 30, letterSpacing: -0.3, color: colors.text },
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 26, color: colors.text },
  bodySm: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  label: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  },
  mono: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  metric: { fontFamily: fonts.medium, fontSize: 40, lineHeight: 44, letterSpacing: -1, color: colors.text },
  button: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20 },
};

export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  screenX: 20,
};

export const radius = {
  card: 14,
  control: 14,
  pill: 9999,
};

export const sizes = {
  touch: 44,
  control: 52,
  tabBar: 60,
};

export const motion = {
  fast: 140,
  base: 260,
  slow: 420,
  stagger: 60,
  rise: 10, // translateY awal untuk masuk bertahap
  pressScale: 0.98,
};
