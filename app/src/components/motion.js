// Motion hemat: masuk bertahap, feedback tekan, dan denyut skeleton.
// Semua animasi memakai Animated bawaan (native driver) dan menghormati "Kurangi gerakan".
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable } from 'react-native';
import { motion } from '../theme';

// Satu langganan untuk seluruh aplikasi, bukan satu per komponen.
let reduced = false;
let started = false;
const listeners = new Set();

function publish(value) {
  reduced = !!value;
  listeners.forEach((fn) => fn(reduced));
}

function startWatching() {
  if (started) return;
  started = true;
  AccessibilityInfo.isReduceMotionEnabled?.().then(publish).catch(() => {});
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', publish);
}

export function useReducedMotion() {
  startWatching();
  const [value, setValue] = useState(reduced);
  useEffect(() => {
    listeners.add(setValue);
    setValue(reduced);
    return () => {
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

// Fade + translateY kecil saat komponen pertama kali tampil. `index` memberi jeda bertahap.
export function FadeIn({ index = 0, delay = 0, children, style }) {
  const reduce = useReducedMotion();
  const progress = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      return undefined;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: motion.base,
      delay: delay + Math.min(index, 8) * motion.stagger,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [reduce, progress, index, delay]);

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [motion.rise, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Pengganti "hover lift" di mobile: mengecil sedikit saat ditekan. Saat gerakan dikurangi,
// hanya `pressedStyle` (perubahan warna/opasitas) yang dipakai.
export function PressableScale({ style, pressedStyle, disabled, onPressIn, onPressOut, children, ...rest }) {
  const reduce = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);

  const to = (value) =>
    Animated.spring(scale, { toValue: value, speed: 40, bounciness: 0, useNativeDriver: true }).start();

  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        if (!reduce) to(motion.pressScale);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        to(1);
        onPressOut?.(e);
      }}
      style={[style, pressed && !disabled && pressedStyle, { transform: [{ scale }] }]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}

// Nilai 0→1→0 berulang untuk skeleton. Diam di tengah saat gerakan dikurangi.
export function usePulse() {
  const reduce = useReducedMotion();
  const value = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reduce) {
      value.setValue(0.5);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, value]);
  return value;
}
