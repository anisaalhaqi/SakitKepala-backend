// Kerangka layar dan elemen tipografi bersama.
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Feather from '@expo/vector-icons/Feather';
import { colors, fonts, radius, space, type } from '../theme';

// ------------------------------------------------------------------ teks

export function Display({ children, style, ...rest }) {
  return (
    <Text accessibilityRole="header" style={[type.display, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Title({ children, style, ...rest }) {
  return (
    <Text accessibilityRole="header" style={[type.title, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Heading({ children, style, ...rest }) {
  return (
    <Text style={[type.heading, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Body({ children, muted, small, style, ...rest }) {
  return (
    <Text style={[small ? type.bodySm : type.body, muted && styles.muted, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Label({ children, style, ...rest }) {
  return (
    <Text style={[type.label, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Mono({ children, style, ...rest }) {
  return (
    <Text style={[type.mono, style]} {...rest}>
      {children}
    </Text>
  );
}

// ------------------------------------------------------------------ identitas

const WORDMARK_SIZES = { sm: 20, md: 28, lg: 40 };

export function Wordmark({ size = 'md', style }) {
  const fontSize = WORDMARK_SIZES[size] || WORDMARK_SIZES.md;
  return (
    <View style={[styles.wordmarkRow, style]} accessible accessibilityRole="header" accessibilityLabel="PahamIn">
      <Text style={[styles.wordmark, { fontSize, lineHeight: Math.round(fontSize * 1.15) }]}>
        Paham<Text style={styles.wordmarkAccent}>In</Text>
      </Text>
      <View style={[styles.wordmarkDot, { width: fontSize * 0.18, height: fontSize * 0.18, marginBottom: fontSize * 0.2 }]} />
    </View>
  );
}

// Glow lembut di belakang konten: lapisan atmosfer sekunder, tidak menangkap sentuhan.
export function Glow({ height = 320 }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[colors.glow, 'rgba(148,163,184,0)']}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={[styles.glow, { height }]}
    />
  );
}

// ------------------------------------------------------------------ kerangka layar

// Screen = SafeArea + latar hitam + padding horizontal + keyboard aman.
// `scroll={false}` dipakai bila layar merender FlatList/SectionList sendiri.
export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  edges = ['top'],
  glow = false,
  center = false,
  contentStyle,
}) {
  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.content, center && styles.contentCenter, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={!!refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.onPrimary]}
            progressBackgroundColor={colors.accent}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {glow ? <Glow /> : null}
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {body}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// Lebar konten dibatasi agar tetap nyaman di tablet.
export const contentWidth = { width: '100%', maxWidth: 640, alignSelf: 'center' };

// ------------------------------------------------------------------ panel

const CARD_VARIANTS = {
  default: { backgroundColor: colors.surface, borderColor: colors.border },
  nested: { backgroundColor: colors.surfaceNested, borderColor: colors.border },
  raised: { backgroundColor: colors.surfaceRaised, borderColor: colors.borderStrong },
  outline: { backgroundColor: colors.transparent, borderColor: colors.borderStrong, borderStyle: 'dashed' },
};

export function Card({ children, variant = 'default', tone, compact, style, ...rest }) {
  const toneStyle = tone ? { borderColor: tone.border } : null;
  return (
    <View
      style={[styles.card, CARD_VARIANTS[variant] || CARD_VARIANTS.default, compact && styles.cardCompact, toneStyle, style]}
      {...rest}
    >
      {children}
    </View>
  );
}

export function SectionHeader({ title, icon, count, right, style }) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionTitleRow}>
        {icon ? <Feather name={icon} size={14} color={colors.accent} accessibilityElementsHidden importantForAccessibility="no" /> : null}
        <Label accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Label>
        {count != null ? (
          <View style={styles.count}>
            <Text style={styles.countText}>{count}</Text>
          </View>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function Divider({ style }) {
  return <View style={[styles.divider, style]} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: { color: colors.textSecondary },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: {
    ...contentWidth,
    paddingHorizontal: space.screenX,
    paddingTop: space.md,
    paddingBottom: space.xxl,
    gap: space.md,
  },
  contentCenter: { flexGrow: 1, justifyContent: 'center' },
  glow: { position: 'absolute', top: 0, left: 0, right: 0 },

  wordmarkRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  wordmark: { fontFamily: fonts.medium, color: colors.text, letterSpacing: -0.5 },
  wordmarkAccent: { color: colors.accent },
  wordmarkDot: { borderRadius: radius.pill, backgroundColor: colors.accent },

  card: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: radius.card,
    padding: space.lg,
    gap: space.md,
  },
  cardCompact: { padding: space.md, gap: space.sm },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, minHeight: 24 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexShrink: 1 },
  sectionTitle: { color: colors.textSecondary },
  count: {
    minWidth: 22,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.text },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
