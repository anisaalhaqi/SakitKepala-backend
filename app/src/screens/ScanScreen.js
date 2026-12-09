// Scan benda lewat LensAjar (kelompok Dita): foto benda -> topik belajar -> materi / mulai sesi di PahamIn.
// Foto dikecilkan ke lebar 768 px (saran LensAjar) lalu dikirim ke layanan integrasi; tidak disimpan.
import { useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Api from '../ApiService';
import {
  BackBar,
  Badge,
  Banner,
  Body,
  Button,
  Card,
  FadeIn,
  Label,
  Mono,
  Screen,
  SectionHeader,
  Skeleton,
  Title,
  colors,
  fonts,
  radius,
  space,
} from '../ui';

const MAX_WIDTH = 768;

async function prepareImage(asset) {
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width && asset.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
  return { uri: saved.uri, base64: saved.base64 };
}

const STATUS_MESSAGES = {
  not_recognized: {
    tone: 'warning',
    title: 'Bendanya belum dikenali',
    text: 'Coba foto lebih dekat, dengan cahaya cukup, dan satu benda saja di tengah.',
  },
  unavailable: {
    tone: 'danger',
    title: 'LensAjar sedang tidak bisa dihubungi',
    text: 'Server LensAjar sedang sibuk. Coba kirim ulang foto yang sama, atau foto ulang sebentar lagi.',
  },
  disabled: {
    tone: 'info',
    title: 'Scan belum diaktifkan',
    text: 'Layanan integrasi belum terhubung ke LensAjar.',
  },
};

function MaterialDetail({ state }) {
  if (state.status === 'loading') {
    return (
      <View style={styles.material} accessibilityLabel="Memuat materi">
        <Skeleton height={12} />
        <Skeleton width="80%" height={12} />
        <Skeleton width="60%" height={12} />
      </View>
    );
  }
  if (state.status !== 'ok') {
    return (
      <Body muted small style={styles.material}>
        {state.status === 'not_found' ? 'Materi untuk topik ini belum tersedia.' : 'Materi belum bisa dimuat. Coba lagi.'}
      </Body>
    );
  }
  const m = state.material;
  return (
    <View style={styles.material}>
      {m.summary ? <Body small>{m.summary}</Body> : null}
      {m.key_points?.map((point, i) => (
        <View key={`kp-${i}`} style={styles.bullet}>
          <View style={styles.bulletDot} />
          <Body muted small style={styles.flex}>
            {point}
          </Body>
        </View>
      ))}
      {m.activity ? (
        <View style={styles.activity}>
          <Label>Coba sendiri</Label>
          <Body muted small>
            {m.activity}
          </Body>
        </View>
      ) : null}
      {m.url ? (
        <Button
          title="Buka materi"
          accessibilityHint="Membuka materi di browser"
          icon="external-link"
          variant="ghost"
          size="sm"
          style={styles.linkButton}
          onPress={() => Linking.openURL(m.url).catch(() => {})}
        />
      ) : null}
    </View>
  );
}

function TopicCard({ topic, index, material, onToggle, onLearn }) {
  const meta = [topic.subject, topic.level, topic.minutes ? `${topic.minutes} menit` : ''].filter(Boolean).join(' · ');
  return (
    <FadeIn index={index}>
      <Card variant="nested" compact>
        <Text style={styles.topicTitle}>{topic.title}</Text>
        {meta ? <Mono>{meta}</Mono> : null}
        {topic.reason ? <Body muted small>{topic.reason}</Body> : null}
        {material ? <MaterialDetail state={material} /> : null}
        <View style={styles.topicActions}>
          <Button
            title={material ? 'Tutup materi' : 'Lihat materi'}
            icon={material ? 'chevron-up' : 'file-text'}
            variant="secondary"
            size="sm"
            onPress={() => onToggle(topic)}
          />
          <Button title="Belajar topik ini" icon="arrow-right" size="sm" onPress={() => onLearn(topic)} />
        </View>
      </Card>
    </FadeIn>
  );
}

export default function ScanScreen({ navigation }) {
  const [photo, setPhoto] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState(null);
  const [pickError, setPickError] = useState(null);
  const [materials, setMaterials] = useState({});
  const [lastImage, setLastImage] = useState(null);

  const pick = async (source) => {
    setPickError(null);
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setPickError(source === 'camera' ? 'Izin kamera ditolak. Aktifkan di Pengaturan.' : 'Izin galeri ditolak. Aktifkan di Pengaturan.');
        return;
      }
      const options = { mediaTypes: ['images'], quality: 0.8 };
      const picked =
        source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (picked.canceled || !picked.assets?.length) return;

      setScanning(true);
      setResult(null);
      setMaterials({});
      const image = await prepareImage(picked.assets[0]);
      setPhoto(image.uri);
      setLastImage(image.base64);
      setResult(await Api.scanImage(image.base64, 'image/jpeg'));
    } catch {
      setPickError('Foto tidak bisa diproses. Coba foto lain.');
    } finally {
      setScanning(false);
    }
  };

  // Kirim ulang foto yang sama (LensAjar kadang gagal sesaat); tidak perlu memotret lagi.
  const retry = async () => {
    if (!lastImage || scanning) return;
    setScanning(true);
    setResult(null);
    try {
      setResult(await Api.scanImage(lastImage, 'image/jpeg'));
    } finally {
      setScanning(false);
    }
  };

  const toggleMaterial = async (topic) => {
    if (materials[topic.ref]) {
      setMaterials(({ [topic.ref]: _removed, ...rest }) => rest);
      return;
    }
    setMaterials((m) => ({ ...m, [topic.ref]: { status: 'loading' } }));
    const r = await Api.getPartnerMaterial(topic.ref);
    setMaterials((m) => (m[topic.ref] ? { ...m, [topic.ref]: r } : m));
  };

  // Hasil scan menjadi topic sesi baru di tab Belajar (pengguna tinggal menulis pertanyaan).
  const learn = (topic) => navigation.navigate('Utama', { screen: 'Belajar', params: { prefillTopic: topic.title } });

  const message = result && result.status !== 'ok' ? STATUS_MESSAGES[result.status] || STATUS_MESSAGES.unavailable : null;

  return (
    <Screen>
      <BackBar title="Scan benda · LensAjar" onBack={() => navigation.goBack()} />
      <FadeIn style={styles.hero}>
        <Title>Belajar dari benda di sekitarmu</Title>
        <Body muted>Foto satu benda, misalnya daun, apel, atau roda. LensAjar mencarikan topik belajar yang berkaitan.</Body>
      </FadeIn>

      <Card compact>
        {photo ? <Image source={{ uri: photo }} style={styles.photo} accessibilityLabel={result?.object?.name ? `Foto ${result.object.name} yang di-scan` : 'Foto yang di-scan'} /> : null}
        <View style={styles.pickRow}>
          <Button title="Ambil foto" icon="camera" onPress={() => pick('camera')} loading={scanning} style={styles.flex} />
          <Button
            title="Galeri"
            icon="image"
            variant="secondary"
            onPress={() => pick('library')}
            disabled={scanning}
            style={styles.flex}
          />
        </View>
        {scanning ? (
          <View accessibilityLiveRegion="polite">
            <Label>Mengenali benda</Label>
            <Body small>LensAjar sedang menganalisis foto. Biasanya 5–20 detik.</Body>
          </View>
        ) : null}
      </Card>

      {pickError ? <Banner>{pickError}</Banner> : null}
      {message ? (
        <Banner
          tone={message.tone}
          title={message.title}
          onRetry={result.status === 'unavailable' && lastImage ? retry : undefined}
          retryLabel="Coba lagi dengan foto ini"
        >
          {message.text}
        </Banner>
      ) : null}

      {result?.status === 'ok' ? (
        <Card compact>
          <SectionHeader title="Topik belajar" icon="compass" count={result.topics.length} />
          {result.object ? (
            <Badge label={`${result.object.emoji ? `${result.object.emoji} ` : ''}${result.object.name}`} tone="success" />
          ) : null}
          {result.topics.map((topic, i) => (
            <TopicCard
              key={topic.ref}
              topic={topic}
              index={i}
              material={materials[topic.ref]}
              onToggle={toggleMaterial}
              onLearn={learn}
            />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: space.xs },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  pickRow: { flexDirection: 'row', gap: space.sm },
  topicTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.text },
  topicActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xxs },
  material: { gap: space.xs, marginTop: space.xxs },
  bullet: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start' },
  bulletDot: { width: 4, height: 4, borderRadius: radius.pill, backgroundColor: colors.accent, marginTop: 9 },
  activity: { gap: 2 },
  linkButton: { alignSelf: 'flex-start', marginLeft: -space.sm },
});
