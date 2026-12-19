import 'react-native-gesture-handler';
import { IBMPlexMono_500Medium, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import { Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold } from '@expo-google-fonts/outfit';
import { Syne_700Bold, Syne_800ExtraBold } from '@expo-google-fonts/syne';
import LogBox from '@expo/log-box/LogBox';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChromeProvider } from '../components/chrome';
import { Mark } from '../components/ui';
import { StoreProvider, useStore } from '../context/store';
import { colors, type as font } from '../theme/tokens';

LogBox.ignoreLogs(["The action 'ROUTE_NAMES_CHANGED'"]);
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  );
}

function Root() {
  const { ready, signedIn, user, geo } = useStore();
  const [fontsLoaded, fontError] = useFonts({
    Syne_800ExtraBold,
    Syne_700Bold,
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  });
  const booting = !ready || (!fontsLoaded && !fontError);
  const authed = !booting && signedIn && user?.kyc === 'approved' && Boolean(geo?.allowed);
  const authHref = !geo?.allowed ? '/gate' : signedIn ? '/kyc' : '/welcome';

  useEffect(() => {
    if ((fontsLoaded || fontError) && ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, fontError, ready]);

  return (
    <View style={styles.root}>
      <LinearGradient colors={['rgba(255,92,57,0.14)', 'rgba(255,92,57,0)']} style={styles.glow} pointerEvents="none" />
      <View style={styles.column}>
        <ChromeProvider>
          <StatusBar style="light" />
          {booting ? null : (
            <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: colors.bg } }}>
              <Stack.Protected guard={authed} redirectTo={authHref}>
                <Stack.Screen name="(main)" />
              </Stack.Protected>
              <Stack.Protected guard={!authed} redirectTo="/">
                <Stack.Screen name="(auth)" />
              </Stack.Protected>
            </Stack>
          )}
          <Toast />
        </ChromeProvider>
      </View>
      {booting && (
        <View style={styles.boot}>
          <Mark size={42} />
          <Text style={styles.bootText}>APEX</Text>
        </View>
      )}
    </View>
  );
}

function Toast() {
  const { toast, dismissToast } = useStore();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <Pressable onPress={dismissToast} style={[styles.toast, { top: insets.top + 8 }]}>
      <Text style={styles.toastText}>{toast}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 140 },
  column: { flex: 1, width: '100%', maxWidth: Platform.OS === 'web' ? 480 : undefined, alignSelf: 'center' },
  boot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  bootText: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: 4 },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 80,
    backgroundColor: colors.surface3,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  toastText: { color: colors.text, fontFamily: font.medium, fontSize: 14 },
});
