import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Api from '../ApiService';
import { useAuth } from '../AuthContext';
import { validateSessionForm, LIMITS } from '../validation';
import {
  Badge,
  Banner,
  BackBar as _unused,
  Body,
  Button,
  Card,
  Display,
  FadeIn,
  Label,
  Meter,
  Metric,
  Mono,
  Screen,
  SectionHeader,
  Skeleton,
  TextField,
  Wordmark,
  space,
  tierLabel,
  tones,
} from '../ui';

function greetingName(email) {
  if (!email) return null;
  const name = email.split('@')[0];
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : null;
}

function QuotaCard({ quota, failed, onRetry, exhausted }) {
  if (!quota) {
    return (
      <Card compact>
        {failed ? (
          <View style={styles.quotaFailed}>
            <Body small style={styles.flex}>
              Info kuota belum bisa dimuat. Kamu tetap bisa membuat sesi.
            </Body>
            <Button title="Coba lagi" size="sm" variant="ghost" icon="rotate-cw" onPress={onRetry} />
          </View>
        ) : (
          <View style={styles.quotaSkeleton} accessibilityLabel="Memuat kuota">
            <Skeleton width="40%" height={12} />
            <Skeleton width={72} height={36} />
            <Skeleton height={4} />
          </View>
        )}
      </Card>
    );
  }

  const unlimited = quota.limit == null;
  const tone = exhausted ? 'danger' : !unlimited && quota.remaining === 1 ? 'warning' : undefined;
  return (
    <Card compact tone={exhausted ? tones.danger : undefined}>
      <View style={styles.quotaHead}>
        <Metric
          label="Sisa sesi hari ini"
          value={unlimited ? '∞' : String(quota.remaining)}
          caption={unlimited ? 'tanpa batas harian' : `dari ${quota.limit} sesi`}
          tone={tone}
          style={styles.flex}
        />
        <Badge label={tierLabel(quota.tier).toUpperCase()} tone={quota.tier === 'pro' ? 'success' : 'neutral'} icon={quota.tier === 'pro' ? 'zap' : undefined} />
      </View>
      {!unlimited ? <Meter value={quota.limit - quota.remaining} max={quota.limit} tone={tone || 'neutral'} /> : null}
    </Card>
  );
}

export default function BelajarScreen({ navigation, route }) {
  const { user } = useAuth();
  const [topic, setTopic] = useState('');
  const [question, setQuestion] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [quota, setQuota] = useState(null);
  const [quotaFailed, setQuotaFailed] = useState(false);
  const questionRef = useRef(null);

  const loadQuota = useCallback(() => {
    let alive = true;
    setQuotaFailed(false);
    Api.getSubscription()
      .then((q) => alive && setQuota(q))
      .catch(() => alive && setQuotaFailed(true)); // info kuota bersifat tambahan; form tetap bisa dipakai
    return () => {
      alive = false;
    };
  }, []);

  useFocusEffect(loadQuota);

  // Topik dari hasil scan LensAjar: isi kolom topik, pengguna tinggal menulis pertanyaan.
  const prefillTopic = route?.params?.prefillTopic;
  useEffect(() => {
    if (!prefillTopic) return;
    setTopic(prefillTopic.slice(0, LIMITS.topic.max));
    setErrors({});
    navigation.setParams({ prefillTopic: undefined });
    setTimeout(() => questionRef.current?.focus(), 350);
  }, [prefillTopic, navigation]);

  const quotaEmpty = quota && quota.limit != null && quota.remaining === 0;
  const quotaError = error?.code === 'QUOTA_EXCEEDED';

  const submit = async () => {
    if (loading) return;
    const found = validateSessionForm({ topic, question });
    setErrors(found);
    setError(null);
    if (Object.keys(found).length) return;

    setLoading(true);
    try {
      const session = await Api.createSession(topic.trim(), question.trim());
      if (session.quota) setQuota(session.quota);
      setTopic('');
      setQuestion('');
      navigation.navigate('DetailSesi', { sessionId: session.session_id, initial: session });
    } catch (err) {
      if (err.code === 'QUOTA_EXCEEDED') {
        setQuota((q) => (q ? { ...q, remaining: 0 } : q));
      }
      if (err.status === 422) setErrors(err.fields);
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  const name = greetingName(user?.email);

  return (
    <Screen glow>
      <FadeIn style={styles.hero}>
        <View style={styles.topRow}>
          <Wordmark size="sm" />
          {name ? <Mono numberOfLines={1} style={styles.hello}>Halo, {name}</Mono> : null}
        </View>
        <Display>Mau paham apa hari ini?</Display>
        <Body muted>Penjelasan langsung tampil. Hasil akhir dibuka setelah kamu menulis ulang intisarinya.</Body>
      </FadeIn>

      <FadeIn index={1}>
        <QuotaCard quota={quota} failed={quotaFailed} onRetry={loadQuota} exhausted={quotaEmpty || quotaError} />
      </FadeIn>

      {quotaEmpty || quotaError ? (
        <Banner tone="warning" title="Kuota harian habis" icon="moon">
          {quotaError ? error.message : 'Kuota harian paket Free (5 sesi) habis. Coba lagi besok.'}
          {'\n'}Paket Free dibatasi 5 sesi per hari, Pro tanpa batas. Sesi lamamu tetap bisa dibuka di Riwayat.
        </Banner>
      ) : null}

      {error && !quotaError ? (
        <Banner onRetry={error.code === 'TIMEOUT' || error.code === 'NETWORK' ? submit : undefined}>{error.message}</Banner>
      ) : null}

      <FadeIn index={2}>
        <Card>
          <SectionHeader title="Sesi baru" icon="plus-square" />
          <View style={styles.partnerRow}>
            <Button
              title="Scan benda"
              icon="camera"
              variant="secondary"
              size="sm"
              onPress={() => navigation.navigate('Scan')}
              accessibilityHint="Membuka scan benda LensAjar untuk mencari topik belajar"
            />
            <Button
              title="Kelas video"
              icon="play-circle"
              variant="secondary"
              size="sm"
              onPress={() => navigation.navigate('KatalogVideo')}
              accessibilityHint="Membuka daftar kelas video NobarIlmu"
            />
          </View>
          <TextField
            label="Topik"
            value={topic}
            onChangeText={setTopic}
            error={errors.topic}
            max={LIMITS.topic.max}
            helper={`${LIMITS.topic.min}–${LIMITS.topic.max} karakter`}
            placeholder="mis. rekursi"
            autoCapitalize="none"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => questionRef.current?.focus()}
            editable={!loading}
          />
          <TextField
            inputRef={questionRef}
            label="Pertanyaan"
            value={question}
            onChangeText={setQuestion}
            error={errors.question}
            max={LIMITS.question.max}
            helper={`${LIMITS.question.min}–${LIMITS.question.max} karakter`}
            multiline
            placeholder="mis. Tolong buatkan fungsi faktorial rekursif"
            editable={!loading}
          />
          <Button
            title="Buat sesi belajar"
            icon="arrow-right"
            onPress={submit}
            loading={loading}
            disabled={quotaEmpty}
          />
          {loading ? (
            <View style={styles.pending} accessibilityLiveRegion="polite">
              <Label>Menyusun penjelasan</Label>
              <Body small>AI sedang menyusun penjelasan. Ini bisa memakan waktu hingga 30 detik.</Body>
            </View>
          ) : null}
        </Card>
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: space.sm, paddingTop: space.xs, paddingBottom: space.xs },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginBottom: space.sm },
  hello: { flexShrink: 1 },
  quotaHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  quotaSkeleton: { gap: space.xs },
  quotaFailed: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pending: { gap: space.xxs },
  partnerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
