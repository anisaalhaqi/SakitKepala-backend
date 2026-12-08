// Kelas video dari NobarIlmu (kelompok Fariz/Riko), dibuka dari "Kelas video terkait" di Detail Sesi.
// Data lewat layanan integrasi; video diputar di aplikasi/situs YouTube.
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import * as Api from '../ApiService';
import {
  BackBar,
  Badge,
  Body,
  Button,
  Card,
  EmptyState,
  FadeIn,
  Mono,
  PressableScale,
  Screen,
  SectionHeader,
  SkeletonCard,
  Title,
  colors,
  fonts,
  radius,
  space,
} from '../ui';

export function formatDuration(sec) {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function VideoRow({ video, index, onOpen }) {
  return (
    <FadeIn index={index}>
      <PressableScale
        onPress={() => onOpen(video)}
        accessibilityRole="button"
        accessibilityLabel={`Tonton ${video.title} di YouTube`}
        style={styles.video}
        pressedStyle={styles.videoPressed}
      >
        <View style={styles.thumbWrap}>
          {video.thumbnail_url ? (
            <Image source={{ uri: video.thumbnail_url }} style={styles.thumb} accessibilityIgnoresInvertColors />
          ) : null}
          <View style={styles.play}>
            <Feather name="play" size={16} color={colors.onPrimary} />
          </View>
        </View>
        <View style={styles.videoMain}>
          <Text style={styles.videoTitle} numberOfLines={3}>
            {video.title}
          </Text>
          <Mono>
            {index + 1}
            {video.duration_sec ? ` · ${formatDuration(video.duration_sec)}` : ''}
          </Mono>
        </View>
        <Feather name="external-link" size={16} color={colors.textMuted} />
      </PressableScale>
    </FadeIn>
  );
}

export default function KelasVideoScreen({ navigation, route }) {
  const { classRef, title } = route.params;
  const [state, setState] = useState({ status: 'loading' });

  const load = useCallback(() => {
    let alive = true;
    setState({ status: 'loading' });
    Api.getPartnerClass(classRef).then((r) => alive && setState(r));
    return () => {
      alive = false;
    };
  }, [classRef]);

  useEffect(load, [load]);

  const openVideo = (video) => Linking.openURL(video.watch_url).catch(() => {});
  const detail = state.status === 'ok' ? state.detail : null;

  return (
    <Screen>
      <BackBar title="Kelas video · NobarIlmu" onBack={() => navigation.goBack()} />

      {state.status === 'loading' ? (
        <View style={styles.gap}>
          <Title>{title}</Title>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </View>
      ) : detail ? (
        <>
          <FadeIn style={styles.hero}>
            <Title>{detail.title}</Title>
            {detail.summary ? <Mono>{detail.summary}</Mono> : null}
            {detail.description ? <Body muted>{detail.description}</Body> : null}
            {detail.tags?.length ? (
              <View style={styles.tags}>
                {detail.tags.map((tag) => (
                  <Badge key={tag} label={`#${tag}`} />
                ))}
              </View>
            ) : null}
          </FadeIn>
          <Card compact>
            <SectionHeader title="Daftar video" icon="play-circle" count={detail.videos.length} />
            {detail.videos.length ? (
              detail.videos.map((video, i) => <VideoRow key={video.watch_url} video={video} index={i} onOpen={openVideo} />)
            ) : (
              <Body muted small>Kelas ini belum punya video yang bisa diputar.</Body>
            )}
          </Card>
          <Body muted small>
            Video dibuka di YouTube. Untuk nonton bareng dan Catatan Detik, pakai aplikasi NobarIlmu.
          </Body>
        </>
      ) : (
        <EmptyState
          icon={state.status === 'not_found' ? 'search' : 'wifi-off'}
          tone={state.status === 'not_found' ? undefined : 'warning'}
          title={state.status === 'not_found' ? 'Kelas tidak ditemukan' : 'NobarIlmu sedang tidak bisa dihubungi'}
          action={
            state.status === 'not_found' ? null : (
              <Button title="Coba lagi" icon="rotate-cw" variant="secondary" size="sm" onPress={load} />
            )
          }
        >
          {state.status === 'not_found'
            ? 'Kelas ini mungkin sudah dihapus oleh NobarIlmu.'
            : 'Belajarmu tetap jalan. Coba buka lagi sebentar lagi.'}
        </EmptyState>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.sm },
  hero: { gap: space.xs },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  video: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.xs,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceNested,
  },
  videoPressed: { backgroundColor: colors.surfacePressed },
  thumbWrap: {
    width: 112,
    aspectRatio: 16 / 9,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: { ...StyleSheet.absoluteFillObject },
  play: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoMain: { flex: 1, gap: 2 },
  videoTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
});
