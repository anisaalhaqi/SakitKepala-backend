// Baris atas dengan tombol kembali, untuk layar tumpukan (stack) di luar tab.
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { colors, radius, sizes, space } from '../theme';
import { Label } from './layout';
import { PressableScale } from './motion';

export function BackBar({ title, onBack, right }) {
  return (
    <View style={styles.bar}>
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
      <Label style={styles.title}>{title}</Label>
      {right || <View />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: -space.xs },
  back: {
    width: sizes.touch,
    height: sizes.touch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPressed: { backgroundColor: colors.surfaceNested },
  title: { flex: 1 },
});
