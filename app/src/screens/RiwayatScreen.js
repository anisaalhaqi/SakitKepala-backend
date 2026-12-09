import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Feather from '@expo/vector-icons/Feather';
import * as Api from '../ApiService';
import {
  AttemptDots,
  Banner,
  Body,
  Button,
  EmptyState,
  FadeIn,
  Label,
  ListItem,
  Mono,
  PressableScale,
  Screen,
  SectionHeader,
  SkeletonCard,
  StatusPill,
  TextField,
  Title,
  colors,
  contentWidth,
  fonts,
  radius,
  sizes,
  space,
  tones,
  formatDate,
} from '../ui';

const EMPTY = { __empty: true };

const FILTERS = [
  { key: 'all', label: 'Semua' },
  { key: 'locked', label: 'Terkunci' },
  { key: 'unlocked', label: 'Terbuka' },
];

function Header({ error, onRetry, query, onQuery, filter, onFilter, showTools }) {
  return (
    <View style={styles.header}>
      <Title>Riwayat</Title>
      <Body muted small>
        Sesi yang pernah kamu buat dan bukti setiap cek pemahaman yang kamu lolosi.
      </Body>
      {error ? <Banner onRetry={onRetry}>{error.message}</Banner> : null}
      {showTools ? (
        <>
          <TextField
            label="Cari sesi"
            value={query}
            onChangeText={onQuery}
            placeholder="Topik atau pertanyaan"
            autoCapitalize="none"
            returnKeyType="search"
          />
          <View style={styles.filters} accessibilityRole="tablist">
            {FILTERS.map((f) => {
              const on = filter === f.key;
              return (
                <PressableScale
                  key={f.key}
                  onPress={() => onFilter(f.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`Tampilkan sesi ${f.label.toLowerCase()}`}
                  style={[styles.filter, on && styles.filterOn]}
                  pressedStyle={styles.filterPressed}
                >
                  <Text style={[styles.filterText, on && styles.filterTextOn]}>{f.label}</Text>
                </PressableScale>
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}

function SessionRow({ item, index, onOpen }) {
  const locked = item.status !== 'UNLOCKED';
  return (
    <FadeIn index={index}>
      <ListItem
        title={item.topic}
        subtitle={formatDate(item.created_at)}
        accessibilityLabel={`Buka sesi ${item.topic}`}
        onPress={() => onOpen(item.session_id)}
        meta={
          <View style={styles.rowMeta}>
            <StatusPill status={item.status} final={locked && item.attempts_left === 0} />
            {locked && item.attempts_left != null ? <AttemptDots left={item.attempts_left} /> : null}
          </View>
        }
      />
    </FadeIn>
  );
}

// "Sertifikat kecil": menonjolkan bahwa ini bukti lolos logic checkpoint.
function ProofCard({ item, index, onOpen }) {
  return (
    <FadeIn index={index}>
      <PressableScale
        onPress={() => onOpen(item.session_id)}
        accessibilityRole="button"
        accessibilityLabel={`Bukti belajar ${item.topic}, lolos pada percobaan ke-${item.attempt_no}`}
        style={styles.proof}
        pressedStyle={styles.proofPressed}
      >
        <View style={styles.seal}>
          <Feather name="award" size={20} color={colors.success} />
        </View>
        <View style={styles.proofMain}>
          <Label style={styles.proofLabel}>Lolos cek pemahaman</Label>
          <Text style={styles.proofTitle} numberOfLines={2}>
            {item.topic}
          </Text>
          <View style={styles.perforation} />
          <Mono>
            Lolos pada percobaan ke-{item.attempt_no} · {formatDate(item.passed_at)}
          </Mono>
        </View>
      </PressableScale>
    </FadeIn>
  );
}

export default function RiwayatScreen({ navigation }) {
  const [sessions, setSessions] = useState(null);
  const [proofs, setProofs] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const visibleSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (sessions || []).filter((item) => {
      if (filter === 'locked' && item.status === 'UNLOCKED') return false;
      if (filter === 'unlocked' && item.status !== 'UNLOCKED') return false;
      if (!q) return true;
      return `${item.topic || ''} ${item.question || ''}`.toLowerCase().includes(q);
    });
  }, [sessions, query, filter]);
  const filtering = !!query.trim() || filter !== 'all';

  const load = useCallback(async () => {
    setError(null);
    try {
      const [s, p] = await Promise.all([Api.listSessions(), Api.getProofOfLearning()]);
      setSessions(s);
      setProofs(p);
    } catch (err) {
      setError(err);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const open = useCallback((sessionId) => navigation.navigate('DetailSesi', { sessionId }), [navigation]);

  // Loading pertama: skeleton.
  if (!sessions && !error) {
    return (
      <Screen>
        <Header />
        <View style={styles.skeletons} accessibilityLabel="Memuat riwayat">
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
        </View>
      </Screen>
    );
  }

  // Gagal sebelum ada data sama sekali.
  if (!sessions) {
    return (
      <Screen>
        <Header />
        <EmptyState
          icon="wifi-off"
          tone="danger"
          title="Riwayat gagal dimuat"
          action={<Button title="Coba lagi" icon="rotate-cw" variant="secondary" onPress={load} />}
        >
          {error.message}
        </EmptyState>
      </Screen>
    );
  }

  const sections = [
    {
      key: 'sessions',
      title: 'Sesi belajar',
      icon: 'layers',
      count: visibleSessions.length,
      data: visibleSessions.length ? visibleSessions : [EMPTY],
    },
    { key: 'proofs', title: 'Bukti belajar', icon: 'award', count: proofs?.length ?? 0, data: proofs?.length ? proofs : [EMPTY] },
  ];

  const renderItem = ({ item, index, section }) => {
    if (item.__empty) {
      return section.key === 'sessions' ? (
        <View style={styles.emptyBox}>
          {filtering && sessions.length ? (
            <EmptyState
              icon="search"
              title="Tidak ada sesi yang cocok"
              action={
                <Button
                  title="Hapus pencarian"
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    setQuery('');
                    setFilter('all');
                  }}
                />
              }
            >
              Coba kata kunci lain atau ubah filter.
            </EmptyState>
          ) : (
            <EmptyState
              icon="book-open"
              title="Belum ada sesi"
              action={<Button title="Mulai belajar" size="sm" onPress={() => navigation.navigate('Belajar')} />}
            >
              Buat sesi pertamamu di tab Belajar.
            </EmptyState>
          )}
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <EmptyState icon="award" title="Belum ada bukti belajar">
            Bukti tercatat setiap kali kamu lolos cek pemahaman.
          </EmptyState>
        </View>
      );
    }
    return section.key === 'sessions' ? (
      <SessionRow item={item} index={index} onOpen={open} />
    ) : (
      <ProofCard item={item} index={index} onOpen={open} />
    );
  };

  return (
    <Screen scroll={false}>
      <SectionList
        sections={sections}
        keyExtractor={(item, index) => (item.__empty ? `empty-${index}` : item.session_id)}
        renderItem={renderItem}
        renderSectionHeader={({ section }) => (
          <SectionHeader title={section.title} icon={section.icon} count={section.count} style={styles.sectionHeader} />
        )}
        ListHeaderComponent={
          <Header
            error={error}
            onRetry={load}
            query={query}
            onQuery={setQuery}
            filter={filter}
            onFilter={setFilter}
            showTools={sessions.length > 0}
          />
        }
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={Gap}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
        initialNumToRender={10}
        windowSize={7}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.accent}
            colors={[colors.onPrimary]}
            progressBackgroundColor={colors.accent}
          />
        }
      />
    </Screen>
  );
}

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  header: { gap: space.xs, paddingBottom: space.xs },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  filter: {
    minHeight: sizes.touch,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterPressed: { backgroundColor: colors.surfacePressed },
  filterText: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  filterTextOn: { color: colors.onPrimary },
  skeletons: { gap: space.xs, marginTop: space.md },
  list: { ...contentWidth, paddingHorizontal: space.screenX, paddingTop: space.md, paddingBottom: space.xxl },
  sectionHeader: { marginTop: space.lg, marginBottom: space.sm },
  gap: { height: space.xs },
  rowMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm, marginTop: 4 },
  emptyBox: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
  },
  proof: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: tones.success.border,
    backgroundColor: colors.surface,
  },
  proofPressed: { backgroundColor: colors.surfaceNested },
  seal: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: tones.success.border,
    backgroundColor: tones.success.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofMain: { flex: 1, gap: 4 },
  proofLabel: { color: colors.success },
  proofTitle: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.text },
  perforation: {
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    marginVertical: 4,
  },
});
