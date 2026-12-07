// Status, metrik, banner, skeleton, empty state, dan item daftar.
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors, fonts, radius, space, tones, type } from '../theme';
import { PressableScale, usePulse } from './motion';
import { Wordmark } from './layout';

// ------------------------------------------------------------------ badge & status

export function Badge({ label, tone = 'neutral', icon, style }) {
  const t = tones[tone] || tones.neutral;
  return (
    <View style={[styles.badge, { backgroundColor: t.bg, borderColor: t.border }, style]}>
      {icon ? <Feather name={icon} size={11} color={t.fg} /> : null}
      <Text style={[styles.badgeText, { color: t.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

// LOCKED → netral + gembok; UNLOCKED → sukses + gembok terbuka. `final` = percobaan habis.
export function StatusPill({ status, final = false, style }) {
  const unlocked = status === 'UNLOCKED';
  const label = unlocked ? 'TERBUKA' : 'TERKUNCI';
  return (
    <View accessible accessibilityLabel={`Status: ${label.toLowerCase()}`} style={style}>
      <Badge label={label} icon={unlocked ? 'unlock' : 'lock'} tone={unlocked ? 'success' : final ? 'danger' : 'neutral'} />
    </View>
  );
}

// ------------------------------------------------------------------ metrik

export function Metric({ value, label, caption, tone, style }) {
  const color = tone ? (tones[tone] || tones.neutral).fg : colors.text;
  return (
    <View style={[styles.metric, style]} accessible accessibilityLabel={`${label}: ${value}${caption ? `, ${caption}` : ''}`}>
      <Text style={type.label}>{label}</Text>
      <Text style={[type.metric, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {caption ? <Text style={type.mono}>{caption}</Text> : null}
    </View>
  );
}

// Batang kemajuan tipis (mis. kuota terpakai).
export function Meter({ value, max, tone = 'neutral' }) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const t = tones[tone] || tones.neutral;
  return (
    <View style={styles.meter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.meterFill, { width: `${ratio * 100}%`, backgroundColor: t.fg }]} />
    </View>
  );
}

// x/3 percobaan. Warna mengikuti sisa: 3–2 netral, 1 peringatan, 0 bahaya.
export function AttemptDots({ left, total = 3, showLabel = true }) {
  const safeLeft = Math.max(0, Math.min(total, Number.isFinite(left) ? left : total));
  const tone = safeLeft === 0 ? 'danger' : safeLeft === 1 ? 'warning' : 'neutral';
  const t = tones[tone];
  return (
    <View
      style={styles.attempts}
      accessible
      accessibilityLabel={`Sisa ${safeLeft} dari ${total} percobaan`}
    >
      <View style={styles.dots}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              i < safeLeft ? { backgroundColor: t.fg, borderColor: t.fg } : { borderColor: t.border },
            ]}
          />
        ))}
      </View>
      {showLabel ? (
        <Text style={[styles.attemptText, { color: t.fg }]}>
          SISA {safeLeft}/{total}
        </Text>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ banner

const BANNER_ICONS = { danger: 'alert-triangle', warning: 'alert-circle', success: 'check-circle', info: 'info', neutral: 'info' };

// Banner level layar. `tone="error"` diterima sebagai alias `danger`.
export function ErrorBanner({ tone = 'danger', title, children, onRetry, retryLabel = 'Coba lagi', icon, style }) {
  const key = tone === 'error' ? 'danger' : tone;
  const t = tones[key] || tones.danger;
  return (
    <View
      style={[styles.banner, { backgroundColor: t.bg, borderColor: t.border }, style]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Feather name={icon || BANNER_ICONS[key]} size={18} color={t.fg} style={styles.bannerIcon} />
      <View style={styles.bannerBody}>
        {title ? <Text style={[styles.bannerTitle, { color: t.fg }]}>{title}</Text> : null}
        {children ? <Text style={styles.bannerText}>{children}</Text> : null}
        {onRetry ? (
          <PressableScale
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel={retryLabel}
            hitSlop={8}
            style={[styles.retry, { borderColor: t.border }]}
            pressedStyle={{ backgroundColor: t.bg }}
          >
            <Feather name="rotate-cw" size={13} color={t.fg} />
            <Text style={[styles.retryText, { color: t.fg }]}>{retryLabel}</Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

export const Banner = ErrorBanner;

// ------------------------------------------------------------------ loading

export function Skeleton({ width = '100%', height = 14, round = false, style }) {
  const pulse = usePulse();
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] });
  return (
    <Animated.View
      style={[
        styles.skeleton,
        { width, height, borderRadius: round ? radius.pill : 8, opacity },
        style,
      ]}
    />
  );
}

// Blok kartu skeleton generik: judul pendek + beberapa baris.
export function SkeletonCard({ lines = 3, style }) {
  return (
    <View style={[styles.skeletonCard, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Skeleton width="35%" height={12} />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={i === lines - 1 ? '60%' : '100%'} />
      ))}
    </View>
  );
}

export function Loading({ label = 'Memuat…', brand = false }) {
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      {brand ? <Wordmark size="lg" /> : null}
      <ActivityIndicator color={colors.accent} />
      <Text style={type.mono}>{label}</Text>
    </View>
  );
}

// ------------------------------------------------------------------ empty state

export function EmptyState({ icon = 'inbox', title, children, action, tone, style }) {
  const t = tone ? tones[tone] : null;
  return (
    <View style={[styles.empty, style]}>
      <View style={[styles.emptyIcon, t && { backgroundColor: t.bg, borderColor: t.border }]}>
        <Feather name={icon} size={22} color={t ? t.fg : colors.accent} />
      </View>
      <Text style={[type.heading, styles.textCenter]}>{title}</Text>
      {children ? <Text style={[type.bodySm, styles.textCenter]}>{children}</Text> : null}
      {action ? <View style={styles.emptyAction}>{action}</View> : null}
    </View>
  );
}

// ------------------------------------------------------------------ item daftar

export function ListItem({ title, subtitle, meta, icon, right, onPress, accessibilityLabel, style }) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      style={[styles.item, style]}
      pressedStyle={styles.itemPressed}
    >
      {icon ? (
        <View style={styles.itemIcon}>
          <Feather name={icon} size={18} color={colors.accent} />
        </View>
      ) : null}
      <View style={styles.itemMain}>
        <Text style={styles.itemTitle} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={type.mono} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {meta}
      </View>
      {right}
      <Feather name="chevron-right" size={18} color={colors.textMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontFamily: fonts.monoBold, fontSize: 11, lineHeight: 14, letterSpacing: 0.8 },

  metric: { gap: space.xxs },
  meter: { height: 4, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: radius.pill },

  attempts: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 10, height: 10, borderRadius: radius.pill, borderWidth: 1.5 },
  attemptText: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 0.8 },

  banner: {
    flexDirection: 'row',
    gap: space.sm,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.md,
  },
  bannerIcon: { marginTop: 2 },
  bannerBody: { flex: 1, gap: space.xs },
  bannerTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  bannerText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    marginTop: 2,
  },
  retryText: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 0.4 },

  skeleton: { backgroundColor: colors.surfaceRaised },
  skeletonCard: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.lg, backgroundColor: colors.bg },

  empty: { alignItems: 'center', gap: space.xs, paddingVertical: space.lg, paddingHorizontal: space.md },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceNested,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  emptyAction: { marginTop: space.sm, alignSelf: 'stretch' },
  textCenter: { textAlign: 'center' },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 72,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  itemPressed: { backgroundColor: colors.surfaceNested },
  itemIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.surfaceNested,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemMain: { flex: 1, gap: 3 },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.text },
});
