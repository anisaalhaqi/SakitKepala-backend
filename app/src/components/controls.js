// Tombol dan input teks.
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors, fonts, radius, sizes, space, type } from '../theme';
import { PressableScale } from './motion';

const BUTTON_VARIANTS = {
  primary: {
    box: { backgroundColor: colors.primary, borderColor: colors.primary },
    pressed: { backgroundColor: colors.accentStrong },
    text: colors.onPrimary,
  },
  secondary: {
    box: { backgroundColor: colors.surfaceNested, borderColor: colors.borderStrong },
    pressed: { backgroundColor: colors.surfacePressed },
    text: colors.text,
  },
  ghost: {
    box: { backgroundColor: colors.transparent, borderColor: colors.transparent },
    pressed: { backgroundColor: colors.surfaceNested },
    text: colors.accentStrong,
  },
  destructive: {
    box: { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
    pressed: { backgroundColor: 'rgba(248,113,113,0.18)' },
    text: colors.danger,
  },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  size = 'md',
  style,
  accessibilityHint,
  accessibilityLabel,
}) {
  const v = BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary;
  const off = disabled || loading;
  const fg = disabled && !loading ? colors.textMuted : v.text;

  return (
    <PressableScale
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy: loading }}
      style={[
        styles.button,
        size === 'sm' && styles.buttonSm,
        v.box,
        disabled && !loading && styles.buttonDisabled,
        variant === 'ghost' && disabled && styles.ghostDisabled,
        style,
      ]}
      pressedStyle={v.pressed}
    >
      {loading ? (
        <ActivityIndicator size="small" color={v.text} />
      ) : icon ? (
        <Feather name={icon} size={size === 'sm' ? 15 : 17} color={fg} />
      ) : null}
      <Text style={[type.button, size === 'sm' && styles.buttonTextSm, { color: fg }]} numberOfLines={1}>
        {title}
      </Text>
    </PressableScale>
  );
}

export function TextField({
  label,
  value,
  onChangeText,
  error,
  helper,
  max,
  multiline,
  minHeight,
  editable = true,
  inputRef,
  onFocus,
  onBlur,
  secureToggle = false, // tampilkan tombol lihat/sembunyikan isi (untuk kata sandi)
  ...rest
}) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const over = max ? value.length > max : false;

  return (
    <View style={styles.field}>
      <View style={styles.fieldHead}>
        <Text style={type.label}>{label}</Text>
        {max ? (
          <Text
            style={[styles.counter, over && styles.counterOver]}
            accessibilityLabel={`${value.length} dari ${max} karakter`}
          >
            {value.length}/{max}
          </Text>
        ) : null}
      </View>
      <View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        editable={editable}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.accent}
        cursorColor={colors.text}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline && styles.inputMultiline,
          multiline && minHeight ? { minHeight } : null,
          focused && styles.inputFocused,
          error && styles.inputError,
          !editable && styles.inputDisabled,
          secureToggle && styles.inputWithToggle,
        ]}
        accessibilityLabel={label}
        accessibilityHint={error || helper}
        accessibilityState={{ disabled: !editable }}
        {...rest}
        secureTextEntry={secureToggle ? hidden : rest.secureTextEntry}
      />
      {secureToggle ? (
        <PressableScale
          onPress={() => setHidden((h) => !h)}
          accessibilityRole="button"
          accessibilityLabel={hidden ? `Tampilkan ${label.toLowerCase()}` : `Sembunyikan ${label.toLowerCase()}`}
          style={styles.toggle}
        >
          <Feather name={hidden ? 'eye' : 'eye-off'} size={20} color={colors.textSecondary} />
        </PressableScale>
      ) : null}
      </View>
      {error ? (
        <View style={styles.message} accessibilityLiveRegion="polite">
          <Feather name="alert-circle" size={14} color={colors.danger} style={styles.messageIcon} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : helper ? (
        <Text style={styles.helper}>{helper}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: sizes.control,
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  buttonSm: { minHeight: sizes.touch, paddingHorizontal: space.md },
  buttonTextSm: { fontSize: 14 },
  buttonDisabled: { backgroundColor: colors.surface, borderColor: colors.border },
  ghostDisabled: { backgroundColor: colors.transparent, borderColor: colors.transparent },

  field: { gap: space.xs },
  fieldHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  counter: { fontFamily: fonts.mono, fontSize: 12, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  counterOver: { color: colors.danger },
  input: {
    minHeight: sizes.control,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceNested,
    paddingHorizontal: space.md,
    paddingVertical: 14,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.text,
  },
  inputMultiline: { minHeight: 132, textAlignVertical: 'top', lineHeight: 24, paddingTop: 14 },
  inputFocused: { borderColor: colors.borderFocus, backgroundColor: colors.surfaceRaised },
  inputWithToggle: { paddingRight: sizes.touch },
  toggle: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputError: { borderColor: colors.danger },
  inputDisabled: { opacity: 0.5 },
  message: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  messageIcon: { marginTop: 2 },
  errorText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.danger },
  helper: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.textMuted },
});
