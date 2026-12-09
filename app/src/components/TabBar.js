// Tab bar kustom: gelap, border atas tipis, ikon + label, indikator halus di tab aktif.
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { colors, fonts, motion, radius, sizes, space } from '../theme';
import { useReducedMotion } from './motion';

const ICONS = { Belajar: 'book-open', Riwayat: 'clock', Akun: 'user' };

function TabItem({ label, icon, focused, onPress, onLongPress }) {
  const reduce = useReducedMotion();
  const active = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      active.setValue(focused ? 1 : 0);
      return;
    }
    Animated.timing(active, { toValue: focused ? 1 : 0, duration: motion.fast, useNativeDriver: true }).start();
  }, [focused, reduce, active]);

  const color = focused ? colors.text : colors.textMuted;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
    >
      <Animated.View style={[styles.indicator, { opacity: active, transform: [{ scaleX: active }] }]} />
      <Feather name={icon} size={20} color={color} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function TabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.xs) }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = options.tabBarLabel ?? options.title ?? route.name;
        const focused = state.index === index;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });

        return (
          <TabItem
            key={route.key}
            label={label}
            icon={ICONS[route.name] || 'circle'}
            focused={focused}
            onPress={onPress}
            onLongPress={onLongPress}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
    paddingTop: 6,
  },
  item: {
    flex: 1,
    minHeight: sizes.tabBar - 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  itemPressed: { opacity: 0.7 },
  indicator: {
    position: 'absolute',
    top: -6,
    width: 28,
    height: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.accentStrong,
  },
  label: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.4 },
});
