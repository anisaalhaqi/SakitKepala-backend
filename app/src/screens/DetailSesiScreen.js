import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, Easing, Linking, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Clipboard from 'expo-clipboard';
import * as Api from '../ApiService';
import { getDraft, loadDraft, setDraft } from '../drafts';
import { validateSummary, LIMITS } from '../validation';
import {
  AttemptDots,
  Badge,
  Banner,
  Body,
  Button,
  Card,
  EmptyState,
  FadeIn,
  Label,
  Mono,
  PressableScale,
  Screen,
  SectionHeader,
  Skeleton,
  SkeletonCard,
  StatusPill,
  TextField,
  colors,
  fonts,
  motion,
  radius,
  sizes,
  space,
  tones,
  type,
  formatDate,
  useReducedMotion,
} from '../ui';

function exportText(data) {
  return [
    `Topik: ${data.topic}`,
    `Pertanyaan: ${data.question}`,
    '',
    'Penjelasan:',
    data.explanation,
    '',
    'Hasil akhir:',
    data.final_result,
    '',
    'Catatan pemahamanku:',
    data.understanding_notes,
    '',
    `Bukti belajar: lolos pada percobaan ke-${data.proof_of_learning.attempt_no}, ${formatDate(data.proof_of_learning.passed_at)}`,
  ].join('\n');
}

// ------------------------------------------------------------------ bagian-bagian layar

function TopBar({ onBack, status, final }) {
  return (
    <View style={styles.topBar}>
      <PressableScale
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="Kembali"
        hitSlop={4}
        style={styles.back}
        pressedStyle={styles.backPressed}
      >
        <Feather name="chevron-left" size={22} color={colors.text} />
      </PressableScale>
      <Label style={styles.topBarTitle} accessibilityRole="header">
        Detail sesi
      </Label>
      {status ? <StatusPill status={status} final={final} /> : <View />}
    </View>
  );
}

function DetailSkeleton() {
  return (
    <View style={styles.skeleton} accessibilityLabel="Memuat sesi…">
      <Skeleton width="30%" height={12} />
      <Skeleton height={26} />
      <Skeleton width="70%" height={26} />
      <SkeletonCard lines={6} style={styles.skeletonGap} />
      <SkeletonCard lines={3} />
    </View>
  );
}

// Ikon gembok terbuka yang "muncul" saat hasil akhir terbuka.
function UnlockMark() {
  const reduce = useReducedMotion();
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      pop.setValue(1);
      return;
    }
    Animated.timing(pop, {
      toValue: 1,
      duration: motion.slow,
      easing: Easing.out(Easing.back(2)),
      useNativeDriver: true,
    }).start();
  }, [reduce, pop]);
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  return (
    <Animated.View style={[styles.mark, styles.markSuccess, { opacity: pop, transform: [{ scale }] }]}>
      <Feather name="unlock" size={18} color={colors.success} />
    </Animated.View>
  );
}

// Penanda alur: Penjelasan -> Cek pemahaman -> Hasil akhir. Pengguna tahu sedang di langkah mana.
const STEPS = ['Penjelasan', 'Cek pemahaman', 'Hasil akhir'];

function Stepper({ unlocked, lockedFinal }) {
  const current = unlocked ? 2 : 1;
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityLabel={
        unlocked
          ? 'Langkah 3 dari 3: hasil akhir terbuka'
          : lockedFinal
            ? 'Langkah 2 dari 3: cek pemahaman, percobaan habis'
            : 'Langkah 2 dari 3: cek pemahaman'
      }
    >
      {STEPS.map((label, i) => {
        const done = i < current || unlocked;
        const active = i === current && !unlocked;
        const tone = done ? tones.success : active ? (lockedFinal ? tones.danger : tones.info) : null;
        return (
          <View key={label} style={styles.step}>
            <View
              style={[
                styles.stepDot,
                tone && { borderColor: tone.border, backgroundColor: tone.bg },
              ]}
            >
              {done ? (
                <Feather name="check" size={12} color={tones.success.fg} />
              ) : (
                <Text style={[styles.stepNo, tone && { color: tone.fg }]}>{i + 1}</Text>
              )}
            </View>
            <Text style={[styles.stepLabel, (done || active) && styles.stepLabelOn]} numberOfLines={1}>
              {label}
            </Text>
            {i < STEPS.length - 1 ? <View style={[styles.stepLine, done && styles.stepLineDone]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

// Kriteria lolos, ditampilkan sebelum pengguna menulis (bantuan, bukan tebak-tebakan).
const CRITERIA = [
  'Tulis dengan kata-katamu sendiri, jangan salin kalimat penjelasan.',
  'Sebut konsep kunci dan jelaskan kenapa/bagaimana, bukan cuma apa.',
  'Singkat saja: 2–5 kalimat sudah cukup.',
];

function Criteria() {
  return (
    <Card variant="nested" compact>
      <Label>Supaya lolos</Label>
      {CRITERIA.map((text) => (
        <View key={text} style={styles.bullet}>
          <View style={styles.bulletDot} />
          <Body muted small style={styles.flex}>
            {text}
          </Body>
        </View>
      ))}
    </Card>
  );
}

// Detik berjalan selama AI menilai, agar penantian ~30 detik terasa bergerak.
function useElapsed(running) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) {
      setSeconds(0);
      return undefined;
    }
    const id = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return seconds;
}

// Area hasil akhir saat masih LOCKED: tidak ada konten hasil, hanya penanda terkunci.
function LockedResult({ final, exportEnabled }) {
  return (
    <Card variant="outline" accessibilityLabel="Hasil akhir terkunci">
      <View style={styles.lockedHead}>
        <View style={[styles.mark, final && styles.markDanger]}>
          <Feather name="lock" size={18} color={final ? colors.danger : colors.accent} />
        </View>
        <View style={styles.flex}>
          <Label>Hasil akhir</Label>
          <Text style={type.heading}>{final ? 'Tetap terkunci' : 'Terkunci'}</Text>
        </View>
      </View>
      <Body muted small>
        {final
          ? 'Percobaan sudah habis, jadi hasil akhir sesi ini tidak dapat dibuka.'
          : 'Hasil akhir terbuka setelah kamu lolos cek pemahaman di atas.'}
      </Body>
      <View style={styles.actions}>
        <Button
          title="Salin hasil akhir"
          icon="copy"
          variant="secondary"
          disabled
          accessibilityHint="Belum bisa dipakai: hasil akhir masih terkunci"
        />
        <Button
          title={exportEnabled ? 'Ekspor dengan catatan pemahaman' : 'Ekspor · Khusus Pro'}
          icon="share"
          variant="secondary"
          disabled
          accessibilityHint={
            exportEnabled ? 'Belum bisa dipakai: hasil akhir masih terkunci' : 'Ekspor hanya tersedia untuk paket Pro'
          }
        />
      </View>
    </Card>
  );
}

function PartnerBlock({ title, source, icon, block, render }) {
  // empty / unavailable / disabled (atau tanpa item): disembunyikan, belajar tetap jalan
  if (!(block.status === 'ok' || block.status === 'stale') || !block.items.length) return null;
  return (
    <Card compact>
      <View style={styles.partnerHead}>
        <View style={styles.partnerTitleRow}>
          <Feather name={icon} size={16} color={colors.accent} />
          <View style={styles.flex}>
            <Text style={type.heading}>{title}</Text>
            <Mono>{source}</Mono>
          </View>
        </View>
        {block.status === 'stale' ? <Badge label="Mungkin tidak terbaru" tone="warning" icon="clock" /> : null}
      </View>
      {block.items.map((item, i) => (
        <Card key={`${item.title}-${i}`} variant="nested" compact>
          {render(item)}
        </Card>
      ))}
    </Card>
  );
}

function References({ refs, onOpenClass, onOpenCatalog, lead }) {
  if (!refs) return null;
  const { liveSessions, materials } = refs;
  const visible = [liveSessions, materials].some((b) => (b.status === 'ok' || b.status === 'stale') && b.items.length);
  // NobarIlmu aktif tapi tidak ada kelas yang cocok dengan topic: tetap beri jalan ke katalognya.
  const noMatchingClass = liveSessions.status === 'empty' || (liveSessions.status === 'ok' && !liveSessions.items.length);
  if (!visible && !noMatchingClass) return null;
  return (
    <View style={styles.section}>
      <SectionHeader title="Belajar lebih lanjut" icon="compass" />
      {lead ? <Body muted small>{lead}</Body> : null}
      <PartnerBlock
        title="Kelas video terkait"
        source="NobarIlmu"
        icon="play-circle"
        block={liveSessions}
        render={(item) => (
          <>
            <Text style={styles.partnerTitle}>{item.title}</Text>
            {item.description ? <Body muted small>{item.description}</Body> : null}
            {item.tags?.length ? (
              <View style={styles.tags}>
                {item.tags.map((tag, k) => (
                  <Badge key={`${tag}-${k}`} label={`#${tag}`} />
                ))}
              </View>
            ) : null}
            {item.ref ? (
              <Button
                title="Lihat video"
                icon="play-circle"
                variant="ghost"
                size="sm"
                style={styles.linkButton}
                onPress={() => onOpenClass(item)}
                accessibilityHint="Membuka daftar video kelas ini dari NobarIlmu"
              />
            ) : null}
          </>
        )}
      />
      {noMatchingClass ? (
        <Card compact>
          <View style={styles.partnerTitleRow}>
            <Feather name="play-circle" size={16} color={colors.accent} />
            <View style={styles.flex}>
              <Text style={type.heading}>Kelas video</Text>
              <Mono>NobarIlmu</Mono>
            </View>
          </View>
          <Body muted small>Belum ada kelas video yang cocok dengan topik ini. Lihat semua kelas yang tersedia.</Body>
          <Button
            title="Jelajahi kelas video"
            icon="play-circle"
            variant="ghost"
            size="sm"
            style={styles.linkButton}
            onPress={onOpenCatalog}
          />
        </Card>
      ) : null}
      <PartnerBlock
        title="Materi terkait"
        source="LensAjar"
        icon="file-text"
        block={materials}
        render={(item) => (
          <>
            <Text style={styles.partnerTitle}>{item.title}</Text>
            {item.summary ? <Body muted small>{item.summary}</Body> : null}
            {Array.isArray(item.key_points)
              ? item.key_points.map((point, j) => (
                  <View key={`${item.title}-kp-${j}`} style={styles.bullet}>
                    <View style={styles.bulletDot} />
                    <Body muted small style={styles.flex}>
                      {point}
                    </Body>
                  </View>
                ))
              : null}
            {item.url ? (
              <Button
                title="Buka materi"
                icon="external-link"
                variant="ghost"
                size="sm"
                style={styles.linkButton}
                onPress={() => Linking.openURL(item.url).catch(() => {})}
                accessibilityHint="Membuka materi di browser"
              />
            ) : null}
          </>
        )}
      />
    </View>
  );
}

// ------------------------------------------------------------------ layar

export default function DetailSesiScreen({ navigation, route }) {
  const { sessionId, initial } = route.params;
  const [session, setSession] = useState(initial || null);
  const [loading, setLoading] = useState(!initial);
  const [loadError, setLoadError] = useState(null);
  const [refs, setRefs] = useState(null);

  const [summary, setSummary] = useState(() => getDraft(sessionId));
  const [fieldError, setFieldError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const elapsed = useElapsed(submitting);

  // Draft dari perangkat (aplikasi sempat ditutup): isi kolom bila pengguna belum mengetik.
  useEffect(() => {
    let active = true;
    loadDraft(sessionId).then((text) => {
      if (active && text) setSummary((current) => current || text);
    });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const [copyNote, setCopyNote] = useState(null); // { tone, text }
  const [exporting, setExporting] = useState(false);
  const alive = useRef(true);

  useEffect(() => () => {
    alive.current = false;
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await Api.getSession(sessionId);
      if (alive.current) setSession(data);
    } catch (err) {
      if (alive.current) setLoadError(err);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    load();
  }, [load]);

  const topic = session?.topic;
  useEffect(() => {
    if (topic) Api.getReferences(topic).then((r) => alive.current && setRefs(r));
  }, [topic]);

  const changeSummary = (text) => {
    setSummary(text);
    setDraft(sessionId, text);
  };

  const send = async () => {
    setSubmitting(true);
    try {
      const res = await Api.submitCheckpoint(sessionId, summary.trim());
      setResult(res);
      if (res.passed) {
        setDraft(sessionId, '');
        setSummary('');
      }
      AccessibilityInfo.announceForAccessibility?.(
        res.passed
          ? 'Lolos cek pemahaman. Hasil akhir sekarang terbuka.'
          : `Belum lolos. Sisa ${res.attempts_left} percobaan. ${res.feedback || ''}`,
      );
      await load(); // ambil status, copy_enabled, dan export_enabled terbaru
    } catch (err) {
      if (err.status === 409) await load();
      if (err.status === 422) setFieldError(err.fields.summary || err.message);
      else setSubmitError(err);
    } finally {
      if (alive.current) setSubmitting(false);
    }
  };

  const submit = () => {
    if (submitting) return;
    // Cek panjang + kemiripan dengan penjelasan di HP: salinan mentah tetap memotong percobaan di server.
    const found = validateSummary(summary, session?.explanation);
    setFieldError(found.summary || null);
    setSubmitError(null);
    if (found.summary) {
      AccessibilityInfo.announceForAccessibility?.(found.summary);
      return;
    }
    if (session?.attempts_left === 1) {
      Alert.alert(
        'Percobaan terakhir',
        'Kalau belum lolos, hasil akhir sesi ini terkunci permanen. Baca ulang intisarimu dulu bila perlu.',
        [
          { text: 'Periksa lagi', style: 'cancel' },
          { text: 'Kirim sekarang', onPress: send },
        ],
      );
      return;
    }
    send();
  };

  const copyResult = async () => {
    try {
      await Clipboard.setStringAsync(session.final_result || '');
      setCopyNote({ tone: 'success', text: 'Hasil akhir disalin.' });
    } catch {
      setCopyNote({ tone: 'danger', text: 'Gagal menyalin. Coba lagi.' });
    }
  };

  const exportResult = async () => {
    setExporting(true);
    try {
      const data = await Api.getExport(sessionId);
      await Clipboard.setStringAsync(exportText(data));
      setCopyNote({ tone: 'success', text: 'Ekspor (hasil akhir + catatan pemahaman) disalin.' });
    } catch (err) {
      setCopyNote({ tone: 'danger', text: err.message || 'Ekspor gagal.' });
    } finally {
      setExporting(false);
    }
  };

  const goBack = () => navigation.goBack();

  if (loading) {
    return (
      <Screen edges={['top', 'bottom']}>
        <TopBar onBack={goBack} />
        <DetailSkeleton />
      </Screen>
    );
  }

  if (!session) {
    const notFound = loadError?.status === 404;
    return (
      <Screen edges={['top', 'bottom']}>
        <TopBar onBack={goBack} />
        <EmptyState
          icon={notFound ? 'search' : 'wifi-off'}
          tone={notFound ? undefined : 'danger'}
          title={notFound ? 'Sesi tidak ditemukan' : 'Sesi gagal dimuat'}
          action={
            notFound ? (
              <Button title="Kembali" variant="secondary" onPress={goBack} />
            ) : (
              <Button
                title="Coba lagi"
                icon="rotate-cw"
                onPress={() => {
                  setLoading(true);
                  load();
                }}
              />
            )
          }
        >
          {notFound ? 'Sesi ini tidak ada atau bukan milik akunmu.' : loadError?.message}
        </EmptyState>
      </Screen>
    );
  }

  const unlocked = session.status === 'UNLOCKED';
  const lockedFinal = !unlocked && (session.attempts_left === 0 || result?.locked_final);
  const attemptsLeft = lockedFinal ? 0 : session.attempts_left;
  const failedFeedback = !unlocked && result && !result.passed ? result.feedback : null;
  const feedbackTone = attemptsLeft <= 1 ? 'warning' : 'info';
  const longQuestion = (session.question || '').length > 160;
  const hasRefs =
    !!refs &&
    [refs.liveSessions, refs.materials].some((b) => (b.status === 'ok' || b.status === 'stale') && b.items.length);
  // Setelah gagal, materi mitra paling berguna: tampilkan tepat di bawah cek pemahaman.
  const refsEarly = !unlocked && !lockedFinal && !!failedFeedback;
  const references = (
    <References
      refs={refs}
      lead={refsEarly ? 'Bacaan dan video ini bisa membantumu sebelum mencoba lagi.' : null}
      onOpenClass={(item) => navigation.navigate('KelasVideo', { classRef: item.ref, title: item.title })}
      onOpenCatalog={() => navigation.navigate('KatalogVideo')}
    />
  );

  return (
    <Screen refreshing={false} onRefresh={load} edges={['top', 'bottom']}>
      <TopBar onBack={goBack} status={session.status} final={lockedFinal} />

      {/* Header: topik (mono) + pertanyaan (judul) */}
      <FadeIn style={styles.head}>
        <View style={styles.topicRow}>
          <Feather name="hash" size={13} color={colors.accent} />
          <Mono style={styles.topic} numberOfLines={2}>
            {session.topic}
          </Mono>
        </View>
        <Text accessibilityRole="header" style={longQuestion ? styles.questionLong : type.title} selectable>
          {session.question}
        </Text>
      </FadeIn>

      <Stepper unlocked={unlocked} lockedFinal={lockedFinal} />

      {loadError ? <Banner onRetry={load}>{loadError.message}</Banner> : null}

      {/* 1. Penjelasan: selalu terbuka */}
      <FadeIn index={1}>
        <Card>
          <SectionHeader title="Penjelasan" icon="book-open" />
          <Body selectable>{session.explanation}</Body>
        </Card>
      </FadeIn>

      {/* 2. Form intisari (logic checkpoint) */}
      {!unlocked ? (
        <FadeIn index={2}>
          <Card tone={lockedFinal ? tones.danger : undefined}>
            <SectionHeader
              title="Cek pemahaman"
              icon="edit-3"
              right={<AttemptDots left={attemptsLeft} />}
            />

            {lockedFinal ? (
              <Banner tone="danger" title="Percobaan 3/3 sudah habis">
                Hasil akhir tetap terkunci, tetapi penjelasan di atas tetap bisa kamu baca.
              </Banner>
            ) : (
              <>
                <Body muted small>
                  Tulis ulang intisari penjelasan dengan kata-katamu sendiri. Sisa percobaan: {session.attempts_left} dari 3.
                </Body>
                {!failedFeedback ? <Criteria /> : null}
              </>
            )}

            {failedFeedback ? (
              <Card variant="nested" compact tone={lockedFinal ? tones.danger : tones[feedbackTone]}>
                <View style={styles.feedbackHead}>
                  <Label style={{ color: (lockedFinal ? tones.danger : tones[feedbackTone]).fg }}>Feedback penilaian</Label>
                  <AttemptDots left={attemptsLeft} showLabel={false} />
                </View>
                <Body small style={styles.feedbackText}>
                  {failedFeedback}
                </Body>
                {!lockedFinal && hasRefs ? (
                  <Body muted small>Masih bingung? Baca materi atau tonton video terkait di bawah sebelum mencoba lagi.</Body>
                ) : null}
              </Card>
            ) : null}

            {submitError ? (
              <Banner
                onRetry={
                  submitError.code === 'TIMEOUT' || submitError.code === 'NETWORK' || submitError.status === 503
                    ? submit
                    : undefined
                }
              >
                {submitError.message}
              </Banner>
            ) : null}

            <TextField
              label="Intisari pemahaman"
              value={summary}
              onChangeText={changeSummary}
              error={fieldError}
              max={LIMITS.summary.max}
              helper={`Minimal ${LIMITS.summary.min} karakter, dengan kata-katamu sendiri.`}
              multiline
              minHeight={180}
              editable={!lockedFinal && !submitting}
              placeholder={`Minimal ${LIMITS.summary.min} karakter`}
            />
            <Button
              title={submitting ? 'Menilai intisari…' : 'Kirim intisari'}
              icon="send"
              onPress={submit}
              loading={submitting}
              disabled={lockedFinal}
            />
            {submitting ? (
              <Mono accessibilityLiveRegion="polite">
                AI sedang menilai intisarimu ({elapsed} dtk). Biasanya selesai dalam 30 detik.
              </Mono>
            ) : null}
          </Card>
        </FadeIn>
      ) : null}

      {refsEarly ? references : null}

      {unlocked && result?.passed ? <Banner tone="success" title="Lolos cek pemahaman">{result.feedback}</Banner> : null}

      {/* 3. Hasil akhir: konten hanya saat UNLOCKED */}
      {unlocked ? (
        // key berbeda agar panel dipasang ulang dan transisi LOCKED → UNLOCKED terlihat
        <FadeIn key="result-unlocked" index={2}>
          <Card tone={tones.success}>
            <View style={styles.lockedHead}>
              <UnlockMark />
              <View style={styles.flex}>
                <Label style={styles.successLabel}>Hasil akhir</Label>
                <Text style={type.heading}>Terbuka</Text>
              </View>
            </View>
            <Card variant="nested" compact>
              <Body selectable={session.copy_enabled}>{session.final_result}</Body>
            </Card>
            {copyNote ? <Banner tone={copyNote.tone}>{copyNote.text}</Banner> : null}
            <View style={styles.actions}>
              <Button title="Salin hasil akhir" icon="copy" onPress={copyResult} disabled={!session.copy_enabled} />
              <Button
                title={session.export_enabled ? 'Ekspor dengan catatan pemahaman' : 'Ekspor · Khusus Pro'}
                icon="share"
                variant="secondary"
                onPress={exportResult}
                loading={exporting}
                disabled={!session.export_enabled}
                accessibilityHint="Menyalin hasil akhir dan catatan pemahaman ke clipboard"
              />
            </View>
          </Card>
        </FadeIn>
      ) : (
        <FadeIn key="result-locked" index={3}>
          <LockedResult final={lockedFinal} exportEnabled={session.export_enabled} />
        </FadeIn>
      )}

      {/* 4. Referensi terkait (opsional) */}
      {refsEarly ? null : references}

      <Mono style={styles.meta}>Dibuat {formatDate(session.created_at)}</Mono>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginHorizontal: -space.xs },
  back: {
    width: sizes.touch,
    height: sizes.touch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPressed: { backgroundColor: colors.surfaceNested },
  topBarTitle: { flex: 1 },
  skeleton: { gap: space.sm, marginTop: space.sm },
  skeletonGap: { marginTop: space.sm },

  head: { gap: space.xs, paddingBottom: space.xs },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topic: { color: colors.accentStrong, flexShrink: 1 },
  questionLong: { ...type.heading, fontFamily: fonts.medium, fontSize: 19, lineHeight: 27 },

  feedbackHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  feedbackText: { color: colors.text },

  lockedHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceNested,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markSuccess: { borderColor: tones.success.border, backgroundColor: tones.success.bg },
  markDanger: { borderColor: tones.danger.border, backgroundColor: tones.danger.bg },
  successLabel: { color: colors.success },
  actions: { gap: space.xs },

  section: { gap: space.sm, marginTop: space.xs },
  partnerHead: { gap: space.xs },
  partnerTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  partnerTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.text },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  bullet: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start' },
  bulletDot: { width: 4, height: 4, borderRadius: radius.pill, backgroundColor: colors.accent, marginTop: 9 },
  linkButton: { alignSelf: 'flex-start', marginLeft: -space.sm },

  meta: { textAlign: 'center', marginTop: space.sm },

  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.xxs },
  step: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNo: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.textMuted },
  stepLabel: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.textMuted },
  stepLabelOn: { color: colors.text },
  stepLine: { flex: 1, minWidth: 6, height: 1, backgroundColor: colors.border },
  stepLineDone: { backgroundColor: tones.success.border },
});
