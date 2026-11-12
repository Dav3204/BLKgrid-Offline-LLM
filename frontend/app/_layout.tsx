import { useCallback, useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { StatusBar } from "expo-status-bar";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { Splash } from "@/src/components/splash";
import { queryClient } from "@/src/query-client";
import { AuthProvider, useAuth } from "@/src/auth/auth-context";
import { PrefsProvider, usePrefs } from "@/src/state/prefs";
import { useTheme } from "@/src/theme";
import { LibraryProvider, useLibrary } from "@/src/local/library";
import { DownloadsProvider } from "@/src/local/downloads";

const SPLASH_MS = 1600;

// Do not mount any route/query before persisted privacy preferences are known.
function RootNavigator() {
  const { status } = useAuth();
  const { ready: prefsReady } = usePrefs();
  const { ready: libraryReady } = useLibrary();
  const { colors, scheme } = useTheme();
  const [held, setHeld] = useState(true);
  const [splash, setSplash] = useState(true);
  useEffect(() => { const timer = setTimeout(() => setHeld(false), SPLASH_MS); return () => clearTimeout(timer); }, []);
  const hide = useCallback(() => setSplash(false), []);
  const ready = status !== 'loading' && prefsReady && libraryReady;
  return <View style={[styles.root, { backgroundColor: colors.surface }]}>
    <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    {ready && <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="terms" options={{ animation: 'fade' }} />
      <Stack.Protected guard={status === 'unauthenticated'}><Stack.Screen name="(auth)" /></Stack.Protected>
      <Stack.Protected guard={status === 'authenticated'}>
        <Stack.Screen name="chat/[id]" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="library" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="keys" options={{ animation: 'slide_from_right' }} />
      </Stack.Protected>
    </Stack>}
    {splash && <Splash leaving={ready && !held} onGone={hide} />}
  </View>;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <QueryClientProvider client={queryClient}>
            <KeyboardProvider>
              <BottomSheetModalProvider>
                <AuthProvider>
                  <PrefsProvider>
                    <LibraryProvider>
                      <DownloadsProvider>
                        <RootNavigator />
                      </DownloadsProvider>
                    </LibraryProvider>
                  </PrefsProvider>
                </AuthProvider>
              </BottomSheetModalProvider>
            </KeyboardProvider>
          </QueryClientProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
