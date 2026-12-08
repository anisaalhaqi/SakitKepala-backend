// Katalog kelas video NobarIlmu (kelompok Fariz/Riko). Dibuka dari tab Belajar atau Detail Sesi,
// tidak bergantung pada topic sesi. Tap kelas -> daftar video (KelasVideoScreen).
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Api from '../ApiService';
import {
  BackBar,
  Body,
  Button,
  EmptyState,
  FadeIn,
  ListItem,
  Screen,
  SkeletonCard,
  Title,
  space,
} from '../ui';

export default function KatalogVideoScreen({ navigation }) {
  const [state, setState] = useState({ status: 'loading', items: [] });

  const load = useCallback(() => {
    let alive = true;
    setState({ status: 'loading', items: [] });
    Api.getPartnerClasses().then((r) => alive && setState(r));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(load, [load]);

  const open = (item) => navigation.navigate('KelasVideo', { classRef: item.ref, title: item.title });
  const items = state.items.filter((item) => item.ref);

  return (
    <Screen>
      <BackBar title="Kelas video · NobarIlmu" onBack={() => navigation.goBack()} />
      <FadeIn style={styles.hero}>
        <Title>Belajar lewat video pendek</Title>
        <Body muted>Kelas mini pilihan dari NobarIlmu: 3–5 video YouTube satu tema.</Body>
      </FadeIn>

      {state.status === 'loading' ? (
        <View style={styles.list}>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </View>
      ) : items.length ? (
        <View style={styles.list}>
          {items.map((item, i) => (
            <FadeIn key={item.ref} index={i}>
              <ListItem
                icon="play-circle"
                title={item.title}
                subtitle={item.description}
                accessibilityLabel={`Buka kelas ${item.title}`}
                onPress={() => open(item)}
              />
            </FadeIn>
          ))}
        </View>
      ) : (
        <EmptyState
          icon={state.status === 'ok' || state.status === 'empty' ? 'inbox' : 'wifi-off'}
          tone={state.status === 'unavailable' ? 'warning' : undefined}
          title={
            state.status === 'unavailable'
              ? 'NobarIlmu sedang tidak bisa dihubungi'
              : state.status === 'disabled'
                ? 'Kelas video belum diaktifkan'
                : 'Belum ada kelas video'
          }
          action={
            state.status === 'unavailable' ? (
              <Button title="Coba lagi" icon="rotate-cw" variant="secondary" size="sm" onPress={load} />
            ) : null
          }
        >
          {state.status === 'disabled'
            ? 'Layanan integrasi belum terhubung ke NobarIlmu.'
            : 'Belajarmu tetap jalan. Coba buka lagi sebentar lagi.'}
        </EmptyState>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.xs },
  list: { gap: space.sm },
});
