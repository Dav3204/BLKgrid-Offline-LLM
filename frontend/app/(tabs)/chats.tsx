import React, { useCallback, useMemo } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { makeStyles, useTheme } from "@/src/theme";
import { useAuth } from "@/src/auth/auth-context";
import { usePrefs } from "@/src/state/prefs";
import { usesNativeTabs } from "@/src/navigation";

type Conversation = {
  id: string;
  title: string;
  last_preview: string;
  updated_at: string;
  model_id: string;
  engine: string;
};

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
    backgroundColor: colors.surface,
  },
  largeTitle: { color: colors.onSurface, fontSize: 34, fontWeight: "700", letterSpacing: -0.5 },
  subhead: { color: colors.muted, fontSize: 13, marginTop: 2 },
  row: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 20, paddingVertical: 14,
    backgroundColor: colors.surface,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: "center", justifyContent: "center",
    backgroundColor: colors.brandTertiary, marginRight: 12,
  },
  avatarText: { color: colors.brandPrimary, fontWeight: "600", fontSize: 15 },
  rowBody: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  convTitle: { color: colors.onSurface, fontSize: 17, fontWeight: "500", flex: 1, marginRight: 8 },
  time: { color: colors.muted, fontSize: 13 },
  preview: { color: colors.muted, fontSize: 14, marginTop: 2 } as const,
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: 76 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  emptyTitle: { color: colors.onSurface, fontSize: 20, fontWeight: "600", marginTop: 12 },
  emptyBody: { color: colors.muted, fontSize: 15, textAlign: "center", marginTop: 6, lineHeight: 20 },
  fab: {
    position: "absolute", right: 20,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.brandPrimary,
    alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.2, shadowOffset: { width: 0, height: 4 }, shadowRadius: 10,
    elevation: 6,
  },
}));

function formatTime(iso: string) {
  try {
    const d = new Date(iso);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    if (sameDay) return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    const diff = (now.getTime() - d.getTime()) / 86400000;
    if (diff < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export default function ChatsList() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { authFetch } = useAuth();
  const { prefs } = usePrefs();
  const qc = useQueryClient();
  const tabBarHeight = usesNativeTabs ? 0 : 64;
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["conversations"],
    queryFn: async (): Promise<Conversation[]> => {
      const resp = await authFetch("/api/conversations");
      if (!resp.ok) throw new Error("Failed to fetch");
      const json = await resp.json();
      return json.conversations;
    },
  });

  useFocusEffect(useCallback(() => { refetch(); }, [refetch]));

  const createNewChat = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const resp = await authFetch("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ title: "New Chat", model_id: prefs.modelId, engine: prefs.engine }),
    });
    if (!resp.ok) return;
    const conv = (await resp.json()) as Conversation;
    qc.invalidateQueries({ queryKey: ["conversations"] });
    router.push(`/chat/${conv.id}`);
  };

  const listPaddingBottom = useMemo(() => tabBarHeight + bottomChrome + 80, [tabBarHeight, bottomChrome]);

  return (
    <View style={styles.root} testID="chats-screen">
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.largeTitle} testID="chats-title">Chats</Text>
        <Text style={styles.subhead}>Private Intelligence</Text>
      </View>
      {isLoading ? (
        <View style={styles.empty}><ActivityIndicator color={colors.brandPrimary} /></View>
      ) : !data || data.length === 0 ? (
        <View style={styles.empty} testID="chats-empty">
          <Ionicons name="sparkles" size={48} color={colors.brandPrimary} />
          <Text style={styles.emptyTitle}>No conversations yet</Text>
          <Text style={styles.emptyBody}>Tap the compose button to start chatting with your on‑device AI.</Text>
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingBottom: listPaddingBottom }}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceSecondary }]}
              onPress={() => router.push(`/chat/${item.id}`)}
              testID={`conversation-row-${item.id}`}
            >
              <View style={styles.avatar}>
                <Ionicons name="sparkles" size={20} color={colors.brandPrimary} />
              </View>
              <View style={styles.rowBody}>
                <View style={styles.titleRow}>
                  <Text style={styles.convTitle} numberOfLines={1}>{item.title || "New Chat"}</Text>
                  <Text style={styles.time}>{formatTime(item.updated_at)}</Text>
                </View>
                <Text style={styles.preview} numberOfLines={1}>{item.last_preview || "Start the conversation…"}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
      <Pressable
        onPress={createNewChat}
        style={[styles.fab, { bottom: tabBarHeight + bottomChrome + 16 }]}
        testID="new-chat-fab"
      >
        <Ionicons name="create" size={26} color={colors.onBrandPrimary} />
      </Pressable>
    </View>
  );
}
