import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Toaster } from '@/components/toast';
import { color } from '@/theme/tokens';

// Must run at module scope, before the first render, or the splash hides
// itself while the fonts are still loading and the app flashes unstyled.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Each weight is its own family: see theme/tokens.ts for why, and
  // scripts/build-fonts.py for why these are built rather than downloaded.
  /* eslint-disable @typescript-eslint/no-require-imports --
     Metro resolves static assets through require(); an ESM import of a .ttf
     does not give useFonts a module id it can load. */
  const [loaded, error] = useFonts({
    'Geist-Regular': require('@/assets/fonts/Geist-Regular.ttf'),
    'Geist-Medium': require('@/assets/fonts/Geist-Medium.ttf'),
    'Geist-SemiBold': require('@/assets/fonts/Geist-SemiBold.ttf'),
    'Geist-Bold': require('@/assets/fonts/Geist-Bold.ttf'),
    'Geist-ExtraBold': require('@/assets/fonts/Geist-ExtraBold.ttf'),
    'GeistMono-Regular': require('@/assets/fonts/GeistMono-Regular.ttf'),
    'GeistMono-Bold': require('@/assets/fonts/GeistMono-Bold.ttf'),
  });
  /* eslint-enable @typescript-eslint/no-require-imports */

  useEffect(() => {
    // Hide on error too. A font that failed to decode is a cosmetic problem;
    // a splash screen that never lifts is a dead app.
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: color.bg }}>
        {/* Dark by default: most screens are cream. Home overrides it,
            because its header is a block of brand green. */}
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: color.bg },
          }}
        />
        <Toaster />
      </View>
    </SafeAreaProvider>
  );
}
