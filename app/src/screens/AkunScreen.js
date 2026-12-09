import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Feather from '@expo/vector-icons/Feather';
import * as Api from '../ApiService';
import { useAuth } from '../AuthContext';
import {
  Badge,
  Banner,
  Body,
  Button,
  Card,
  Divider,
  FadeIn,
  Label,
  Meter,
  Metric,
  Mono,
  Screen,
  SectionHeader,
  Skeleton,
  Title,
  colors,
  fonts,
  radius,
  space,
  tierLabel,
} from '../ui';

// Fasilitas yang membedakan Free dan Pro (sesuai aturan backend).
const PERKS = [
  { label: 'Sesi per hari', free: '5 sesi', pro: 'Tanpa batas' },
  { label: 'Salin hasil akhir', free: true, pro: true },
  { label: 'Ekspor hasil + catatan pemahaman', free: false, pro: true },
];

function PerkValue({ value, highlight }) {
  if (value === true) return <Feather name="check" size={16} color={highlight ? colors.success : colors.accentStrong} accessibilityLabel="Tersedia" />;
  if (value === false) return <Feather name="minus" size={16} color={colors.textMuted} accessibilityLabel="Tidak tersedia" />;
  return <Text style={[styles.perkText, highlight && styles.perkTextOn]}>{value}</Text>;
}

function Row({ label, value }) {
  return (
    <View style={styles.row}>
      <Body muted small>
        {label}
      </Body>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export default function AkunScreen() {
  const { user, logout, refreshUser } = useAuth();
  const [quota, setQuota] = useState(null);
  const [error, setError] = useState(null);
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [q] = await Promise.all([Api.getSubscription(), refreshUser()]);
      setQuota(q);
    } catch (err) {
      setError(err);
    }
  }, [refreshUser]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const tierKey = quota?.tier || user?.tier;
  const tier = tierLabel(tierKey);
  const isPro = tierKey === 'pro';
  const initial = (user?.email || '?').charAt(0).toUpperCase();

  return (
    <Screen>
      <FadeIn style={styles.header}>
        <Title>Akun</Title>
      </FadeIn>

      {error ? <Banner onRetry={load}>{error.message}</Banner> : null}

      <FadeIn index={1}>
        <Card compact style={styles.profile}>
          <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.flex}>
            <Label>Email</Label>
            <Text style={styles.email} numberOfLines={1} ellipsizeMode="middle" selectable>
              {user?.email || '-'}
            </Text>
          </View>
        </Card>
      </FadeIn>

      <FadeIn index={2}>
        <Card>
          <View style={styles.planHead}>
            <SectionHeader title="Paket" icon="layers" />
            <Badge label={tier.toUpperCase()} tone={isPro ? 'success' : 'neutral'} icon={isPro ? 'zap' : undefined} />
          </View>

          <Card variant="nested" compact>
            {quota ? (
              quota.limit == null ? (
                <Metric label="Kuota hari ini" value="∞" caption="Tanpa batas harian" />
              ) : (
                <>
                  <Metric
                    label="Sisa sesi hari ini"
                    value={String(quota.remaining)}
                    caption={`dari ${quota.limit} sesi`}
                    tone={quota.remaining === 0 ? 'danger' : quota.remaining === 1 ? 'warning' : undefined}
                  />
                  <Meter
                    value={quota.used}
                    max={quota.limit}
                    tone={quota.remaining === 0 ? 'danger' : quota.remaining === 1 ? 'warning' : 'neutral'}
                  />
                  <Row label="Terpakai" value={`${quota.used} dari ${quota.limit} sesi`} />
                  <Row label="Sisa" value={`${quota.remaining} sesi`} />
                </>
              )
            ) : error ? (
              <Body muted small>
                Kuota belum bisa dimuat.
              </Body>
            ) : (
              <View style={styles.skeleton} accessibilityLabel="Memuat kuota…">
                <Skeleton width="40%" height={12} />
                <Skeleton width={64} height={36} />
                <Skeleton height={4} />
              </View>
            )}
          </Card>

          <View style={styles.perks}>
            <View style={styles.perkRow}>
              <Label style={styles.flex}>Fasilitas</Label>
              <Label style={[styles.perkCol, !isPro && styles.colActive]}>Free</Label>
              <Label style={[styles.perkCol, isPro && styles.colActive]}>Pro</Label>
            </View>
            {PERKS.map((perk) => (
              <View key={perk.label}>
                <Divider />
                <View style={styles.perkRow}>
                  <Body small style={[styles.flex, styles.perkLabel]}>
                    {perk.label}
                  </Body>
                  <View style={styles.perkCol}>
                    <PerkValue value={perk.free} highlight={!isPro} />
                  </View>
                  <View style={styles.perkCol}>
                    <PerkValue value={perk.pro} highlight={isPro} />
                  </View>
                </View>
              </View>
            ))}
          </View>
          <Mono>Pergantian paket tidak tersedia di aplikasi.</Mono>
        </Card>
      </FadeIn>

      <FadeIn index={3}>
        <Button
          title="Keluar"
          icon="log-out"
          variant="destructive"
          loading={leaving}
          accessibilityHint="Keluar dari akun dan kembali ke layar Masuk"
          onPress={() =>
            Alert.alert('Keluar dari akun?', 'Draft intisari yang belum dikirim di HP ini akan dihapus.', [
              { text: 'Batal', style: 'cancel' },
              {
                text: 'Keluar',
                style: 'destructive',
                onPress: async () => {
                  setLeaving(true);
                  await logout();
                },
              },
            ])
          }
        />
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingTop: space.xs },
  profile: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.medium, fontSize: 20, color: colors.text },
  email: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: colors.text, marginTop: 2 },
  planHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  skeleton: { gap: space.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  value: { fontFamily: fonts.mono, fontSize: 14, color: colors.text, flexShrink: 1, textAlign: 'right' },
  perks: { gap: space.xs },
  perkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 },
  perkLabel: { color: colors.text },
  perkCol: { width: 76, alignItems: 'center', textAlign: 'center' },
  colActive: { color: colors.text },
  perkText: { fontFamily: fonts.mono, fontSize: 12, color: colors.textSecondary, textAlign: 'center' },
  perkTextOn: { color: colors.text },
});
