import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BlurView } from "expo-blur";
import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";

import { makeStyles, useTheme } from "@/src/theme";
import { useAuth } from "@/src/auth/auth-context";
import { usePrefs } from "@/src/state/prefs";
import { SiriGlow } from "@/src/components/siri-glow";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at?: string;
};

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    paddingHorizontal: 12, paddingVertical: 10,
    flexDirection: "row", alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider,
    backgroundColor: colors.surface,
  },
  headerButton: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: "center", justifyContent: "center",
  },
  headerTitleWrap: { flex: 1, alignItems: "center" },
  headerTitle: { color: colors.onSurface, fontSize: 17, fontWeight: "600" },
  headerSubtitle: { color: colors.muted, fontSize: 12, marginTop: 1 },
  list: { flex: 1 },
  bubbleRow: { paddingHorizontal: 12, marginVertical: 2, flexDirection: "row" },
  bubbleRowUser: { justifyContent: "flex-end" },
  bubbleRowAssistant: { justifyContent: "flex-start" },
  bubble: { maxWidth: "80%", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20 },
  bubbleUser: { backgroundColor: colors.brandPrimary, borderBottomRightRadius: 6 },
  bubbleAssistant: { backgroundColor: colors.surfaceSecondary, borderBottomLeftRadius: 6 },
  textUser: { color: colors.onBrandPrimary, fontSize: 16, lineHeight: 21 },
  textAssistant: { color: colors.onSurfaceSecondary, fontSize: 16, lineHeight: 21 },
  typingDotRow: { flexDirection: "row", gap: 4, alignItems: "center" },
  typingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.muted, opacity: 0.6 },
  composeWrap: {
    paddingHorizontal: 10, paddingTop: 8,
  },
  composeBar: {
    flexDirection: "row", alignItems: "flex-end",
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 24, paddingHorizontal: 14, paddingVertical: 6,
    minHeight: 44,
  },
  composeInput: {
    flex: 1, color: colors.onSurface, fontSize: 16,
    paddingVertical: 8, maxHeight: 140,
  },
  sendButton: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.brandPrimary,
    alignItems: "center", justifyContent: "center",
    marginLeft: 6,
  },
  sendButtonDisabled: { backgroundColor: colors.surfaceTertiary },
  emptyState: {
    flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24,
  },
  emptyBadge: { width: 96, height: 96, borderRadius: 48 },
  emptyTitle: { color: colors.onSurface, fontSize: 22, fontWeight: "600", marginTop: 20 },
  emptyBody: { color: colors.muted, fontSize: 15, textAlign: "center", marginTop: 8, lineHeight: 20 },
}));

function TypingIndicator() {
  const styles = useStyles();
  return (
    <View style={[styles.bubbleRow, styles.bubbleRowAssistant]}>
      <View style={[styles.bubble, styles.bubbleAssistant]}>
        <View style={styles.typingDotRow}>
          <View style={styles.typingDot} />
          <View style={styles.typingDot} />
          <View style={styles.typingDot} />
        </View>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { token } = useAuth();
  const { prefs } = usePrefs();

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [convTitle, setConvTitle] = useState("Chat");
  const [modelLabel, setModelLabel] = useState("");
  const listRef = useRef<FlatList<Message>>(null);
  const streamingIdRef = useRef<string | null>(null);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const resp = await fetch(`${BASE}/api/conversations/${id}/messages`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) throw new Error("load failed");
        const json = await resp.json();
        setMessages(json.messages ?? []);
        setConvTitle(json.conversation?.title ?? "Chat");
        setModelLabel(`${json.conversation?.model_id ?? ""} · ${json.conversation?.engine ?? ""}`);
      } catch {}
      setLoading(false);
      scrollToEnd();
    })();
  }, [id, token, scrollToEnd]);

  const canSend = input.trim().length > 0 && !streaming;

  const send = useCallback(async () => {
    if (!canSend) return;
    const text = input.trim();
    setInput("");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    const userMsg: Message = { id: `u-${Date.now()}`, role: "user", content: text };
    const asstId = `a-${Date.now()}`;
    streamingIdRef.current = asstId;
    setMessages((prev) => [...prev, userMsg, { id: asstId, role: "assistant", content: "" }]);
    setStreaming(true);
    scrollToEnd();

    try {
      const resp = await fetch(`${BASE}/api/conversations/${id}/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          content: text,
          model_id: prefs.modelId,
          engine: prefs.engine,
          temperature: prefs.temperature,
          system_prompt: prefs.systemPrompt || null,
        }),
      });

      if (!resp.ok || !resp.body) {
        // Fallback: read text once
        const fallback = await resp.text();
        setMessages((prev) => prev.map((m) => (m.id === asstId ? { ...m, content: fallback || "Error" } : m)));
        setStreaming(false);
        return;
      }

      const reader = (resp.body as any).getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          if (!chunk.trim()) continue;
          const lines = chunk.split("\n");
          let event = "message";
          let data = "";
          for (const line of lines) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            else if (line.startsWith("data:")) data += line.slice(5).trim();
          }
          if (!data) continue;
          try {
            const parsed = JSON.parse(data);
            if (event === "delta" && parsed.content) {
              setMessages((prev) =>
                prev.map((m) => (m.id === asstId ? { ...m, content: m.content + parsed.content } : m)),
              );
              scrollToEnd();
            } else if (event === "error") {
              setMessages((prev) =>
                prev.map((m) => (m.id === asstId ? { ...m, content: `⚠️ ${parsed.message}` } : m)),
              );
            }
          } catch {}
        }
      }
    } catch (e: any) {
      setMessages((prev) =>
        prev.map((m) => (m.id === asstId ? { ...m, content: `⚠️ ${e?.message ?? "Network error"}` } : m)),
      );
    } finally {
      setStreaming(false);
      streamingIdRef.current = null;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }, [canSend, input, id, prefs, token, scrollToEnd]);

  const data = useMemo(() => messages, [messages]);

  return (
    <View style={styles.root} testID="chat-screen">
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable style={styles.headerButton} onPress={() => router.back()} testID="chat-back-button">
          <Ionicons name="chevron-back" size={28} color={colors.brandPrimary} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>{convTitle}</Text>
          {modelLabel ? <Text style={styles.headerSubtitle}>{modelLabel}</Text> : null}
        </View>
        <View style={styles.headerButton} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        {loading ? (
          <View style={styles.emptyState}><ActivityIndicator color={colors.brandPrimary} /></View>
        ) : data.length === 0 ? (
          <View style={styles.emptyState} testID="chat-empty">
            <SiriGlow active radius={48} borderWidth={3}>
              <View style={[styles.emptyBadge, { backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }]}>
                <Ionicons name="sparkles" size={40} color={colors.brandPrimary} />
              </View>
            </SiriGlow>
            <Text style={styles.emptyTitle}>Ask anything</Text>
            <Text style={styles.emptyBody}>
              Your conversation stays with you. Pick a model from the Models tab to switch minds.
            </Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={data}
            style={styles.list}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ paddingVertical: 12 }}
            onContentSizeChange={scrollToEnd}
            renderItem={({ item }) => {
              const isUser = item.role === "user";
              if (!isUser && item.content === "" && streaming) {
                return <TypingIndicator />;
              }
              return (
                <View style={[styles.bubbleRow, isUser ? styles.bubbleRowUser : styles.bubbleRowAssistant]}>
                  <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleAssistant]} testID={`msg-${item.role}`}>
                    <Text style={isUser ? styles.textUser : styles.textAssistant}>{item.content}</Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        <View style={[styles.composeWrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
          {Platform.OS !== "web" ? (
            <BlurView intensity={30} tint={scheme === "dark" ? "dark" : "light"} style={StyleSheet.absoluteFill} />
          ) : null}
          {streaming ? (
            <SiriGlow active radius={24} borderWidth={2}>
              <ComposeBar
                input={input}
                setInput={setInput}
                send={send}
                canSend={canSend}
                streaming={streaming}
              />
            </SiriGlow>
          ) : (
            <ComposeBar
              input={input}
              setInput={setInput}
              send={send}
              canSend={canSend}
              streaming={streaming}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function ComposeBar({
  input, setInput, send, canSend, streaming,
}: {
  input: string;
  setInput: (v: string) => void;
  send: () => void;
  canSend: boolean;
  streaming: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.composeBar}>
      <TextInput
        value={input}
        onChangeText={setInput}
        placeholder={streaming ? "Thinking…" : "Message"}
        placeholderTextColor={colors.muted}
        style={styles.composeInput}
        multiline
        editable={!streaming}
        testID="chat-input"
      />
      <Pressable
        style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
        onPress={send}
        disabled={!canSend}
        testID="chat-send-button"
      >
        <Ionicons name="arrow-up" size={18} color={canSend ? colors.onBrandPrimary : colors.muted} />
      </Pressable>
    </View>
  );
}
