import React, { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";

import { makeStyles, useTheme } from "@/src/theme";
import { useAuth } from "@/src/auth/auth-context";
import { usePrefs } from "@/src/state/prefs";
import { usesNativeTabs } from "@/src/navigation";
import { SiriGlow } from "@/src/components/siri-glow";

type Model = {
  id: string;
  name: string;
  params: string;
  size: string;
  vendor: string;
  on_device: boolean;
  initials: string;
  tint: string;
};

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  largeTitle: { color: colors.onSurface, fontSize: 34, fontWeight: "700", letterSpacing: -0.5 },
  subhead: { color: colors.muted, fontSize: 13, marginTop: 2 },
  sectionLabel: {
    color: colors.muted, fontSize: 13, fontWeight: "500",
    textTransform: "uppercase", letterSpacing: 0.4,
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8,
  },
  cardShell: { marginHorizontal: 20, marginBottom: 12 },
  card: {
    flexDirection: "row", alignItems: "center",
    padding: 16, backgroundColor: colors.surfaceSecondary,
    borderRadius: 20,
  },
  avatar: {
    width: 52, height: 52, borderRadius: 14,
    alignItems: "center", justifyContent: "center", marginRight: 14,
  },
  avatarText: { color: "#FFFFFF", fontWeight: "700", fontSize: 18 },
  cardBody: { flex: 1 },
  modelName: { color: colors.onSurface, fontSize: 17, fontWeight: "600" },
  modelMeta: { color: colors.muted, fontSize: 13, marginTop: 2 },
  rightCol: { alignItems: "flex-end" },
  badge: {
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 999, backgroundColor: colors.brandTertiary,
  },
  badgeText: { color: colors.onBrandTertiary, fontSize: 11, fontWeight: "600" },
  customRow: {
    marginHorizontal: 20, marginTop: 8,
    padding: 16, backgroundColor: colors.surfaceSecondary, borderRadius: 20,
  },
  customLabel: { color: colors.muted, fontSize: 13, marginBottom: 6 },
  input: {
    color: colors.onSurface, fontSize: 16,
    paddingVertical: 8,
  },
  addButton: {
    marginTop: 8, alignSelf: "flex-start",
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
  },
  addButtonText: { color: colors.onBrandPrimary, fontWeight: "600", fontSize: 13 },
  footer: { paddingHorizontal: 24, paddingTop: 12 },
  footerText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center" },
}));

function ModelAvatar({ model }: { model: Model }) {
  const styles = useStyles();
  return (
    <View style={[styles.avatar, { backgroundColor: model.tint }]}>
      <Text style={styles.avatarText}>{model.initials}</Text>
    </View>
  );
}

export default function ModelsScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { authFetch } = useAuth();
  const { prefs, setPrefs } = usePrefs();
  const tabBarHeight = usesNativeTabs ? 0 : 64;
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const [customName, setCustomName] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["models"],
    queryFn: async (): Promise<Model[]> => {
      const resp = await authFetch("/api/models");
      if (!resp.ok) throw new Error("Failed to load");
      const json = await resp.json();
      return json.models;
    },
  });

  const [onDevice, cloud] = useMemo(() => {
    const list = data ?? [];
    return [list.filter((m) => m.on_device), list.filter((m) => !m.on_device)];
  }, [data]);

  const selectModel = (m: Model) => {
    Haptics.selectionAsync().catch(() => {});
    setPrefs({ modelId: m.id, engine: m.on_device ? prefs.engine : "cloud" });
  };

  const addCustom = () => {
    const name = customName.trim();
    if (!name) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCustomName("");
    // Custom models are UI-only placeholders until a native build is plugged in.
    setPrefs({ modelId: `custom-${name.toLowerCase().replace(/\s+/g, "-")}` });
  };

  const Row = ({ m }: { m: Model }) => {
    const selected = prefs.modelId === m.id;
    const inner = (
      <View style={styles.card}>
        <ModelAvatar model={m} />
        <View style={styles.cardBody}>
          <Text style={styles.modelName}>{m.name}</Text>
          <Text style={styles.modelMeta}>{m.vendor} · {m.params} · {m.size}</Text>
        </View>
        <View style={styles.rightCol}>
          {selected ? (
            <Ionicons name="checkmark-circle" size={24} color={colors.brandPrimary} />
          ) : (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{m.on_device ? "Local" : "Cloud"}</Text>
            </View>
          )}
        </View>
      </View>
    );
    return (
      <Pressable style={styles.cardShell} onPress={() => selectModel(m)} testID={`model-row-${m.id}`}>
        {selected ? <SiriGlow active radius={22} borderWidth={2}>{inner}</SiriGlow> : inner}
      </Pressable>
    );
  };

  return (
    <View style={styles.root} testID="models-screen">
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.largeTitle} testID="models-title">Models</Text>
        <Text style={styles.subhead}>Choose the mind powering your chats</Text>
      </View>

      {isLoading ? (
        <View style={{ padding: 24 }}><ActivityIndicator color={colors.brandPrimary} /></View>
      ) : (
        <FlatList
          data={[]}
          keyExtractor={() => "x"}
          renderItem={() => null}
          contentContainerStyle={{ paddingBottom: tabBarHeight + bottomChrome + 40 }}
          ListHeaderComponent={
            <View>
              <Text style={styles.sectionLabel}>On‑device</Text>
              {onDevice.map((m) => <Row key={m.id} m={m} />)}
              <Text style={styles.sectionLabel}>Cloud</Text>
              {cloud.map((m) => <Row key={m.id} m={m} />)}
              <Text style={styles.sectionLabel}>Custom</Text>
              <View style={styles.customRow}>
                <Text style={styles.customLabel}>Add a model by name</Text>
                <TextInput
                  value={customName}
                  onChangeText={setCustomName}
                  placeholder="e.g. Qwen 2.5 7B"
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                  testID="custom-model-input"
                />
                <Pressable style={styles.addButton} onPress={addCustom} testID="custom-model-add">
                  <Text style={styles.addButtonText}>Add</Text>
                </Pressable>
              </View>
              <View style={styles.footer}>
                <Text style={styles.footerText}>
                  On‑device inference requires a native build (CoreML / llama.rn).{"\n"}
                  In preview, the chat is served by the cloud engine.
                </Text>
              </View>
            </View>
          }
        />
      )}
    </View>
  );
}
