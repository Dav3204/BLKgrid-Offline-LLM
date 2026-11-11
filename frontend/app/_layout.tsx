import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { StatusBar } from "expo-status-bar";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { queryClient } from "@/src/query-client";
import { AuthProvider, useAuth } from "@/src/auth/auth-context";
import { PrefsProvider, usePrefs } from "@/src/state/prefs";
import { useTheme } from "@/src/theme";
import { LibraryProvider, useLibrary } from "@/src/local/library";


// Do not mount any route/query before persisted privacy preferences are known.
function RootNavigator() {
  const { status } = useAuth();
  const { ready: prefsReady } = usePrefs();
  const { ready: libraryReady } = useLibrary();
  if (status === 'loading' || !prefsReady || !libraryReady) return <LoadingScreen />;
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Screen name="index" />
    <Stack.Protected guard={status === 'unauthenticated'}><Stack.Screen name="(auth)" /></Stack.Protected>
    <Stack.Protected guard={status === 'authenticated'}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="chat/[id]" options={{ presentation: 'card', animation: 'slide_from_right' }} />
      <Stack.Screen name="keys" options={{ presentation: 'card', animation: 'slide_from_right' }} />
    </Stack.Protected>
  </Stack>;
}

function LoadingScreen() {
  const { colors } = useTheme();
  return (
    <View style={[styles.loading, { backgroundColor: colors.surface }]}>
      <ActivityIndicator color={colors.brandPrimary} />
    </View>
  );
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
                    <StatusBar style="auto" />
                    <RootNavigator />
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

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
