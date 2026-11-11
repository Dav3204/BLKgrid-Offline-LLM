import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { makeStyles, siriGlowStops, useTheme } from "@/src/theme";
import { useAuth } from "@/src/auth/auth-context";

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface },
  content: { flex: 1, paddingHorizontal: 24 },
  heroWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  heroRing: {
    width: 220, height: 220, borderRadius: 999, alignItems: "center", justifyContent: "center",
    marginBottom: 32,
  },
  heroInner: {
    width: 180, height: 180, borderRadius: 999, backgroundColor: colors.surface,
    alignItems: "center", justifyContent: "center",
  },
  siriCore: {
    width: 120, height: 120, borderRadius: 999,
  },
  title: {
    color: colors.onSurface, fontSize: 34, fontWeight: "700",
    textAlign: "center", letterSpacing: -0.5,
  },
  subtitle: {
    color: colors.muted, fontSize: 17, textAlign: "center", marginTop: 12, lineHeight: 22,
  },
  footer: { paddingBottom: 24, gap: 12 },
  appleButton: { height: 54, borderRadius: 14, overflow: "hidden" },
  fallbackButton: {
    height: 54, borderRadius: 14, backgroundColor: colors.surfaceSecondary,
    alignItems: "center", justifyContent: "center",
  },
  fallbackText: { color: colors.onSurfaceSecondary, fontSize: 17, fontWeight: "500" },
  legal: { color: colors.muted, fontSize: 12, textAlign: "center", marginTop: 8 },
  errorText: { color: colors.error, fontSize: 13, textAlign: "center" },
}));

export default function Login() {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { signInWithApple, signInDev } = useAuth();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const ok = await AppleAuthentication.isAvailableAsync();
        setAppleAvailable(ok);
      } catch {
        setAppleAvailable(false);
      }
    })();
  }, []);

  const onApple = async () => {
    try {
      setError(null);
      setBusy(true);
      Haptics.selectionAsync().catch(() => {});
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!cred.identityToken) throw new Error("No identity token from Apple");
      const fullName = cred.fullName ? [cred.fullName.givenName, cred.fullName.familyName].filter(Boolean).join(" ") : null;
      await signInWithApple(cred.identityToken, fullName || null, cred.email ?? null);
    } catch (e: any) {
      if (e?.code === "ERR_REQUEST_CANCELED") return;
      setError(e?.message ?? "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  const onGuest = async () => {
    try {
      setError(null);
      setBusy(true);
      Haptics.selectionAsync().catch(() => {});
      await signInDev("Guest");
    } catch (e: any) {
      setError(e?.message ?? "Could not continue");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="login-screen">
      <View style={styles.content}>
        <View style={styles.heroWrap}>
          <LinearGradient
            colors={siriGlowStops as any}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroRing}
          >
            <View style={styles.heroInner}>
              <LinearGradient
                colors={siriGlowStops as any}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.siriCore}
              />
            </View>
          </LinearGradient>
          <Text style={styles.title} testID="login-title">Private Intelligence</Text>
          <Text style={styles.subtitle}>
            Your personal AI, powered by on‑device models.{"\n"}Private by design.
          </Text>
        </View>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 24 }]}>
          {appleAvailable && Platform.OS === "ios" ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={
                scheme === "dark"
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                  : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
              }
              cornerRadius={14}
              style={styles.appleButton}
              onPress={onApple}
            />
          ) : null}

          <Pressable
            style={styles.fallbackButton}
            onPress={onGuest}
            disabled={busy}
            testID="continue-as-guest-button"
          >
            <Text style={styles.fallbackText}>
              {appleAvailable && Platform.OS === "ios" ? "Continue as Guest" : "Continue"}
            </Text>
          </Pressable>

          {error ? <Text style={styles.errorText} testID="login-error">{error}</Text> : null}

          <Text style={styles.legal}>
            By continuing you agree to the Terms of Use & Privacy Policy.
          </Text>
        </View>
      </View>
    </View>
  );
}
