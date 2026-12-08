import { useCallback, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import Feather from '@expo/vector-icons/Feather';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono/600SemiBold';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { AuthProvider, useAuth } from './src/AuthContext';
import { Loading, TabBar, colors } from './src/ui';
import LoginScreen from './src/screens/LoginScreen';
import BelajarScreen from './src/screens/BelajarScreen';
import DetailSesiScreen from './src/screens/DetailSesiScreen';
import RiwayatScreen from './src/screens/RiwayatScreen';
import AkunScreen from './src/screens/AkunScreen';
import KelasVideoScreen from './src/screens/KelasVideoScreen';
import KatalogVideoScreen from './src/screens/KatalogVideoScreen';
import ScanScreen from './src/screens/ScanScreen';

// Splash native ditahan sampai font siap, agar teks tidak berkedip dari font sistem ke Inter.
SplashScreen.preventAutoHideAsync().catch(() => {});

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.text,
    background: colors.bg,
    card: colors.bg,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};

const stackOptions = { headerShown: false, contentStyle: { backgroundColor: colors.bg } };
const renderTabBar = (props) => <TabBar {...props} />;

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={renderTabBar}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tab.Screen name="Belajar" component={BelajarScreen} options={{ title: 'Belajar' }} />
      <Tab.Screen name="Riwayat" component={RiwayatScreen} />
      <Tab.Screen name="Akun" component={AkunScreen} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { status } = useAuth();

  if (status === 'restoring') {
    return (
      <Stack.Navigator screenOptions={stackOptions}>
        <Stack.Screen name="Pemulihan">{() => <Loading brand label="Memeriksa sesi…" />}</Stack.Screen>
      </Stack.Navigator>
    );
  }

  return (
    <Stack.Navigator screenOptions={stackOptions}>
      {status === 'signedIn' ? (
        <>
          <Stack.Screen name="Utama" component={MainTabs} />
          <Stack.Screen name="DetailSesi" component={DetailSesiScreen} options={{ title: 'Detail Sesi' }} />
          <Stack.Screen name="KatalogVideo" component={KatalogVideoScreen} options={{ title: 'Kelas Video' }} />
          <Stack.Screen name="KelasVideo" component={KelasVideoScreen} options={{ title: 'Kelas Video' }} />
          <Stack.Screen name="Scan" component={ScanScreen} options={{ title: 'Scan Benda' }} />
        </>
      ) : (
        <>
          <Stack.Screen name="Masuk" component={LoginScreen} options={{ title: 'Masuk', animation: 'fade' }} />
          <Stack.Screen name="Daftar" component={LoginScreen} options={{ title: 'Daftar', animation: 'fade' }} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    ...Feather.font,
  });
  const ready = fontsLoaded || !!fontError; // bila font gagal dimuat, tetap jalan dengan font sistem

  useEffect(() => {
    if (fontError) console.warn('Font gagal dimuat, memakai font sistem.', fontError);
  }, [fontError]);

  const onLayout = useCallback(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.bg }} onLayout={onLayout}>
        <AuthProvider>
          <NavigationContainer theme={navTheme}>
            <RootNavigator />
            <StatusBar style="light" />
          </NavigationContainer>
        </AuthProvider>
      </View>
    </SafeAreaProvider>
  );
}
