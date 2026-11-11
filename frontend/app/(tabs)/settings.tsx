import React from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";

import { makeStyles, useTheme } from "@/src/theme";
import { useAuth } from "@/src/auth/auth-context";
import { usePrefs } from "@/src/state/prefs";
import { usesNativeTabs } from "@/src/navigation";

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surfaceSecondary },
  header: {
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
    backgroundColor: colors.surfaceSecondary,
  },
  largeTitle: { color: colors.onSurface, fontSize: 34, fontWeight: "700", letterSpacing: -0.5 },
  sectionLabel: {
    color: colors.muted, fontSize: 13, fontWeight: "500",
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8,
    textTransform: "uppercase", letterSpacing: 0.4,
  },
  group: {
    marginHorizontal: 20, borderRadius: 14,
    backgroundColor: colors.surface, overflow: "hidden",
  },
  row: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingVertical: 14,
    minHeight: 48,
  },
  rowLabel: { flex: 1, color: colors.onSurface, fontSize: 16 },
  rowValue: { color: colors.muted, fontSize: 15, marginRight: 6 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: 16 },
  tempTrack: {
    flex: 1, height: 4, borderRadius: 2,
    backgroundColor: colors.surfaceTertiary, marginHorizontal: 12, overflow: "hidden",
  },
  tempFill: { height: "100%", backgroundColor: colors.brandPrimary },
  stepperGroup: { flexDirection: "row", alignItems: "center" },
  stepperBtn: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center", justifyContent: "center", marginHorizontal: 4,
  },
  input: {
    color: colors.onSurface, fontSize: 15,
    paddingHorizontal: 16, paddingVertical: 12, minHeight: 90,
  },
  footer: { color: colors.muted, fontSize: 12, paddingHorizontal: 20, paddingTop: 6 },
  signOut: {
    marginHorizontal: 20, marginTop: 24, borderRadius: 14,
    backgroundColor: colors.surface, paddingVertical: 14, alignItems: "center",
  },
  signOutText: { color: colors.error, fontSize: 17, fontWeight: "500" },
}));

export default function SettingsScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const { prefs, setPrefs } = usePrefs();
  const tabBarHeight = usesNativeTabs ? 0 : 64;
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const bumpTemp = (delta: number) => {
    Haptics.selectionAsync().catch(() => {});
    const next = Math.max(0, Math.min(2, Math.round((prefs.temperature + delta) * 10) / 10));
    setPrefs({ temperature: next });
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: tabBarHeight + bottomChrome + 40 }}
      testID="settings-screen"
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.largeTitle}>Settings</Text>
      </View>

      <Text style={styles.sectionLabel}>Account</Text>
      <View style={styles.group}>
        <View style={styles.row}>
          <Ionicons name="person-circle" size={24} color={colors.brandPrimary} style={{ marginRight: 10 }} />
          <View style={{ flex: 1 }}>
            <Text style={styles.rowLabel}>{user?.name || "Guest"}</Text>
            {user?.email ? <Text style={styles.rowValue}>{user.email}</Text> : null}
          </View>
        </View>
      </View>

      <Text style={styles.sectionLabel}>Engine</Text>
      <View style={styles.group}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Run on device</Text>
          <Switch
            value={prefs.engine === "on_device"}
            onValueChange={(v) => {
              Haptics.selectionAsync().catch(() => {});
              setPrefs({ engine: v ? "on_device" : "cloud" });
            }}
            trackColor={{ true: colors.success, false: colors.surfaceTertiary }}
            testID="engine-toggle"
          />
        </View>
      </View>
      <Text style={styles.footer}>
        On‑device engine requires a native build. In preview, responses come from the cloud engine.
      </Text>

      <Text style={styles.sectionLabel}>Generation</Text>
      <View style={styles.group}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Temperature</Text>
          <View style={styles.tempTrack}>
            <View style={[styles.tempFill, { width: `${(prefs.temperature / 2) * 100}%` }]} />
          </View>
          <Text style={styles.rowValue}>{prefs.temperature.toFixed(1)}</Text>
          <View style={styles.stepperGroup}>
            <Pressable style={styles.stepperBtn} onPress={() => bumpTemp(-0.1)} testID="temp-down">
              <Ionicons name="remove" size={16} color={colors.onSurface} />
            </Pressable>
            <Pressable style={styles.stepperBtn} onPress={() => bumpTemp(0.1)} testID="temp-up">
              <Ionicons name="add" size={16} color={colors.onSurface} />
            </Pressable>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={{ paddingHorizontal: 4, paddingVertical: 6 }}>
          <Text style={{ paddingHorizontal: 12, paddingTop: 6, color: colors.muted, fontSize: 13 }}>
            System prompt
          </Text>
          <TextInput
            value={prefs.systemPrompt}
            onChangeText={(t) => setPrefs({ systemPrompt: t })}
            multiline
            placeholder="You are a helpful assistant…"
            placeholderTextColor={colors.muted}
            style={styles.input}
            testID="system-prompt-input"
          />
        </View>
      </View>

      <Pressable style={styles.signOut} onPress={() => signOut()} testID="sign-out-button">
        <Text style={styles.signOutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}
