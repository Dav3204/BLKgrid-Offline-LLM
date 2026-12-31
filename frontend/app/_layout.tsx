import { useCallback, useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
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

import { Sheet } from "@/src/components/sheet";
import { registerIfAllowed } from "@/src/push";
import { usePlan } from "@/src/plan";
import { initializeRevenueCat, SubscriptionProvider } from "@/src/subscription";
import { WebDraftProvider } from '@/src/browser/context';
import { MemoryProvider } from '@/src/memory/context';


// The store SDK is set up once, before any screen mounts.
try { initializeRevenueCat(); } catch (err) { console.warn("RevenueCat unavailable:", err); }

// Show notifications that arrive while the app is open.
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}
if (Platform.OS === "android") {
  Notifications.setNotificationChannelAsync("default", { name: "Default", importance: Notifications.AndroidImportance.MAX, sound: "default" });
}

// Tap handling, re-registration on every open, and a weekly reminder when
// notifications are switched on in the app but blocked in the phone's settings.
function PushSetup() {
  const router = useRouter(); const { status, user, localOnly, authFetch } = useAuth(); const { prefs } = usePrefs(); const { colors } = useTheme();
  const [nudge, setNudge] = useState(false);
  const signedIn = status === 'authenticated' && !localOnly; const userId = user?.user_id;
  useEffect(() => {
    if (Platform.OS === "web" || !signedIn) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const data = (response?.notification.request.content.data || {}) as Record<string, unknown>;
      const url = data.deeplink || data.action_url;
      if (typeof url !== 'string' || !url) return;
      if (url.startsWith("http")) Linking.openURL(url).catch(() => {}); else router.push(url as never);
    };
    const tapSub = Notifications.addNotificationResponseReceivedListener(open);
    Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    return () => { tapSub.remove(); };
  }, [router, signedIn]);
  useEffect(() => {
    if (Platform.OS === "web" || !signedIn || !userId || !prefs.notifications) return;
    (async () => {
      const state = await registerIfAllowed(authFetch, userId).catch(() => 'unavailable');
      if (state !== 'blocked') return;
      const last = await AsyncStorage.getItem("pushNudgeAt");
      if (last && Date.now() - Number(last) <= 7 * 24 * 60 * 60 * 1000) return;
      setNudge(true);
    })();
  }, [signedIn, userId, prefs.notifications, authFetch]);
  const dismiss = (openSettings: boolean) => { AsyncStorage.setItem("pushNudgeAt", String(Date.now())).catch(() => {}); setNudge(false); if (openSettings) Linking.openSettings().catch(() => {}); };
  return <Sheet testID="push-nudge-sheet" visible={nudge} title="Notifications are off" onClose={() => dismiss(false)}>
    <Text style={[styles.nudgeText, { color: colors.secondaryText }]}>BLKgrid can’t tell you when a reply or download is ready because notifications are turned off for it in your phone’s settings.</Text>
    <Pressable testID="push-nudge-settings" accessibilityRole="button" style={[styles.nudgeButton, { backgroundColor: colors.ink }]} onPress={() => dismiss(true)}><Text style={[styles.nudgeLabel, { color: colors.onInk }]}>Open Settings</Text></Pressable>
    <Pressable testID="push-nudge-later" accessibilityRole="button" style={styles.nudgeButton} onPress={() => dismiss(false)}><Text style={[styles.nudgeLabel, { color: colors.onSurface }]}>Later</Text></Pressable>
  </Sheet>;
}

// Claims an invite that was opened from a link before the person had signed in.
function InviteClaimer() {
  const { status, localOnly } = useAuth(); const { prefs, setPrefs } = usePrefs(); const { redeem } = usePlan();
  const code = status === 'authenticated' && !localOnly ? prefs.pendingInvite : null;
  useEffect(() => { if (!code) return; setPrefs({ pendingInvite: null }); if (Platform.OS !== 'ios') redeem(code).catch(() => {}); }, [code, redeem, setPrefs]);
  return null;
}

// Do not mount any route/query before persisted privacy preferences are known.
function RootNavigator() {
  const { status } = useAuth();
  const { ready: prefsReady, prefs, setPrefs } = usePrefs();
  const { ready: libraryReady } = useLibrary();
  const { colors, scheme } = useTheme();
  const [splash, setSplash] = useState(true);
  const hide = useCallback(() => setSplash(false), []);
  // Which opening animation to play is decided once, as soon as saved settings are known:
  // the full one until someone has signed in on this device, then just the dot.
  const [splashMode, setSplashMode] = useState<'full' | 'ball' | null>(null);
  useEffect(() => { if (prefsReady && !splashMode) setSplashMode(prefs.signedInBefore ? 'ball' : 'full'); }, [prefsReady, prefs.signedInBefore, splashMode]);
  useEffect(() => { if (prefsReady && status === 'authenticated' && !prefs.signedInBefore) setPrefs({ signedInBefore: true }); }, [prefsReady, status, prefs.signedInBefore, setPrefs]);
  const ready = status !== 'loading' && prefsReady && libraryReady;
  return <View style={[styles.root, { backgroundColor: colors.surface }]}>
    <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    {ready && <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="terms" options={{ animation: 'fade' }} />
      <Stack.Screen name="legal/[doc]" options={{ animation: 'fade' }} />
      <Stack.Screen name="invite/[token]" />
      <Stack.Protected guard={status === 'unauthenticated'}><Stack.Screen name="(auth)" /></Stack.Protected>
      <Stack.Protected guard={status === 'authenticated'}>
        <Stack.Screen name="chat/[id]" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="settings" options={{ animation: 'fade' }} />
        <Stack.Screen name="voice" options={{ animation: 'fade' }} />
        <Stack.Screen name="browser" options={{ animation: 'fade' }} />
        <Stack.Screen name="memory" options={{ animation: 'fade' }} />
        <Stack.Screen name="microphone" options={{ animation: 'fade' }} />
        <Stack.Screen name="library" options={{ animation: 'fade' }} />
        <Stack.Screen name="keys" options={{ animation: 'fade' }} />
        <Stack.Screen name="import" options={{ animation: 'fade' }} />
        <Stack.Screen name="data" options={{ animation: 'fade' }} />
        <Stack.Screen name="invite/index" options={{ animation: 'fade' }} />
        <Stack.Screen name="paywall" options={{ presentation: 'modal', animation: 'fade' }} />
      </Stack.Protected>
    </Stack>}
    {ready && <PushSetup />}
    {ready && <InviteClaimer />}
    {splash && <Splash mode={splashMode} ready={ready} onGone={hide} />}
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
                  <SubscriptionProvider>
                  <PrefsProvider>
                    <LibraryProvider>
                      <DownloadsProvider>
                        <MemoryProvider><WebDraftProvider><RootNavigator /></WebDraftProvider></MemoryProvider>
                      </DownloadsProvider>
                    </LibraryProvider>
                  </PrefsProvider>
                  </SubscriptionProvider>
                </AuthProvider>
              </BottomSheetModalProvider>
            </KeyboardProvider>
          </QueryClientProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 }, nudgeText: { fontSize: 14, lineHeight: 21, fontWeight: '500' }, nudgeButton: { height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', marginTop: 12 }, nudgeLabel: { fontSize: 16, fontWeight: '700' } });
