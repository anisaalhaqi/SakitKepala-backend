// Dipakai untuk dua rute: "Masuk" dan "Daftar".
import { useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import * as Api from '../ApiService';
import { useAuth } from '../AuthContext';
import { validateCredentials, LIMITS } from '../validation';
import {
  Banner,
  Body,
  Button,
  Card,
  FadeIn,
  Label,
  PressableScale,
  Screen,
  TextField,
  Wordmark,
  colors,
  fonts,
  sizes,
  space,
} from '../ui';

export default function LoginScreen({ navigation, route }) {
  const isRegister = route.name === 'Daftar';
  const { login, notice, clearNotice } = useAuth();
  const [email, setEmail] = useState(route.params?.email || '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);
  const info = !isRegister ? route.params?.message : null;

  const submit = async () => {
    if (loading) return;
    const found = validateCredentials({ email, password, confirmPassword: isRegister ? confirm : undefined });
    setErrors(found);
    setServerError(null);
    if (Object.keys(found).length) return;

    setLoading(true);
    try {
      if (isRegister) {
        await Api.register(email.trim(), password);
        navigation.navigate('Masuk', { email: email.trim(), message: 'Akun berhasil dibuat. Silakan masuk.' });
      } else {
        clearNotice();
        await login(email, password); // berhasil -> navigator berpindah ke tab Belajar
      }
    } catch (err) {
      if (err.status === 409) setErrors({ email: 'Email sudah terdaftar.' });
      else if (err.status === 422) setErrors(Object.keys(err.fields).length ? err.fields : {});
      setServerError(err.status === 409 ? null : err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen glow center edges={['top', 'bottom']}>
      <FadeIn style={styles.hero}>
        <Wordmark size="lg" />
        <Label style={styles.tagline}>Belajar sampai benar-benar paham</Label>
        <Body muted>
          {isRegister
            ? 'Buat akun untuk mulai belajar. Paket Free memberi 5 sesi per hari.'
            : 'Baca penjelasan, tulis ulang intisarinya, lalu buka hasil akhirnya.'}
        </Body>
      </FadeIn>

      {notice && !isRegister ? <Banner tone="warning">{notice}</Banner> : null}
      {info ? <Banner tone="success">{info}</Banner> : null}
      {serverError ? <Banner>{serverError}</Banner> : null}

      <FadeIn index={1}>
        <Card>
          <Text style={styles.formTitle} accessibilityRole="header">
            {isRegister ? 'Daftar' : 'Masuk'}
          </Text>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            placeholder="nama@contoh.com"
            textContentType="emailAddress"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            inputRef={passwordRef}
            label="Kata sandi"
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secureToggle
            autoCapitalize="none"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            textContentType={isRegister ? 'newPassword' : 'password'}
            placeholder={`${LIMITS.password.min}–${LIMITS.password.max} karakter`}
            returnKeyType={isRegister ? 'next' : 'go'}
            submitBehavior={isRegister ? 'submit' : undefined}
            onSubmitEditing={isRegister ? () => confirmRef.current?.focus() : submit}
          />
          {isRegister ? (
            <TextField
              inputRef={confirmRef}
              label="Ulangi kata sandi"
              value={confirm}
              onChangeText={setConfirm}
              error={errors.confirmPassword}
              secureToggle
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              placeholder="Tulis ulang kata sandi"
              returnKeyType="go"
              onSubmitEditing={submit}
            />
          ) : null}
          <Button title={isRegister ? 'Daftar' : 'Masuk'} onPress={submit} loading={loading} />
        </Card>
      </FadeIn>

      <FadeIn index={2}>
        <PressableScale
          onPress={() => navigation.navigate(isRegister ? 'Masuk' : 'Daftar')}
          accessibilityRole="link"
          style={styles.switch}
          pressedStyle={styles.switchPressed}
        >
          <Text style={styles.switchMuted}>
            {isRegister ? 'Sudah punya akun? ' : 'Belum punya akun? '}
            <Text style={styles.switchLink}>{isRegister ? 'Masuk' : 'Daftar'}</Text>
          </Text>
        </PressableScale>
      </FadeIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.sm, paddingBottom: space.xs },
  tagline: { color: colors.accent },
  formTitle: { fontFamily: fonts.medium, fontSize: 20, lineHeight: 26, color: colors.text },
  switch: {
    alignSelf: 'center',
    minHeight: sizes.touch,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: 9999,
  },
  switchPressed: { backgroundColor: colors.surfaceNested },
  switchMuted: { fontFamily: fonts.regular, fontSize: 15, color: colors.textSecondary },
  switchLink: { fontFamily: fonts.semibold, color: colors.text, textDecorationLine: 'underline' },
});
