// APK release: Android memblokir http biasa, jadi semua URL di profil build EAS wajib https.
// Kunci API mitra tidak boleh ikut ke aplikasi (dipegang layanan integrasi).
const eas = require('../eas.json');
const app = require('../app.json');

const profiles = Object.entries(eas.build);

test.each(profiles)('profil build %s memakai URL https', (_name, profile) => {
  const env = { ...(eas.build[profile.extends]?.env || {}), ...(profile.env || {}) };
  expect(env.EXPO_PUBLIC_API_URL).toMatch(/^https:\/\//);
  expect(env.EXPO_PUBLIC_INTEGRATION_URL).toMatch(/^https:\/\//);
  expect(Object.keys(env).some((k) => /KEY|SECRET|TOKEN/i.test(k))).toBe(false);
});

test('APK release berbentuk .apk', () => {
  expect(eas.build.preview.android.buildType).toBe('apk');
});

test('ikon dan splash memakai tema gelap PahamIn', () => {
  expect(app.expo.android.adaptiveIcon.backgroundColor).toBe('#000000');
  const splash = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen');
  expect(splash[1].image).toBe('./assets/splash-icon.png');
});
