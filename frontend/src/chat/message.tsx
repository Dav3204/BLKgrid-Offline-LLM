import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { ChatMessage } from '@/src/local/types';
import { useAuth } from '@/src/auth/auth-context';
import { API_URL } from '@/src/config';
import { makeStyles, useTheme } from '@/src/theme';
import { Icon } from '@/src/components/ui';

function GeneratedImage({ id }: { id: string }) {
  const { token, authFetch } = useAuth(); const [uri, setUri] = useState<string | null>(null); const [error, setError] = useState(false); const [attempt, setAttempt] = useState(0); const s = useStyles();
  useEffect(() => { let alive = true; let objectUrl: string | null = null; setError(false); setUri(null);
    if (Platform.OS !== 'web') { setUri(`${API_URL}/api/media/${id}`); return; }
    authFetch(`/api/media/${id}`).then(async res => { if (!res.ok) throw new Error('Image unavailable'); const blob = await res.blob(); objectUrl = URL.createObjectURL(blob); if (alive) setUri(objectUrl); }).catch(() => { if (alive) setError(true); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [id, authFetch, attempt]);
  if (error) return <Pressable testID={`retry-image-${id}`} style={s.imageFallback} onPress={() => setAttempt(n => n + 1)}><Text style={s.sourceText}>Image couldn’t load. Tap to retry.</Text></Pressable>;
  if (!uri) return <View testID={`loading-image-${id}`} style={s.imageFallback}><ActivityIndicator /></View>;
  return <Image testID={`generated-image-${id}`} source={Platform.OS === 'web' ? uri : { uri, headers: { Authorization: `Bearer ${token}` } }} style={s.generatedImage} contentFit="contain" cachePolicy="none" accessibilityLabel="AI generated image" onError={() => setError(true)} />;
}
export function MessageRow({ message, streaming }: { message: ChatMessage; streaming: boolean }) {
  const s = useStyles(); const { colors } = useTheme(); const [sourceError, setSourceError] = useState(''); const user = message.role === 'user';
  return <View testID={`message-${message.id}`} style={[s.row, user && s.userRow]}><View style={user ? s.userBubble : s.assistantBubble}>
    {!message.content && !message.image_id && streaming ? <View testID={`thinking-${message.id}`} style={s.thinking}><ActivityIndicator size="small" color={colors.secondaryText} /><Text style={s.thinkingText}>Thinking…</Text></View> : null}
    {message.image_id && <GeneratedImage id={message.image_id} />}
    {!!message.content && <Text testID={`message-content-${message.id}`} selectable style={user ? s.userText : s.assistantText}>{message.content}</Text>}
    {message.failed && <Text testID={`message-interrupted-${message.id}`} style={s.interrupted}>Reply interrupted</Text>}
  </View>{!!message.citations?.length && <View><Text testID={`sources-label-${message.id}`} style={s.sourcesLabel}>SOURCES</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.sources}>{message.citations.map((url, n) => <Pressable testID={`source-${message.id}-${n}`} key={`${url}-${n}`} style={s.source} onPress={() => { if (/^https:\/\//i.test(url)) Linking.openURL(url).catch(() => setSourceError('Could not open this source.')); }}><Icon name="globe-outline" sf="globe" size={13} color={colors.secondaryText} /><Text style={s.sourceText}>{n + 1}. {url.replace(/^https?:\/\//, '').split('/')[0]}</Text></Pressable>)}</ScrollView>{!!sourceError && <Text testID={`source-error-${message.id}`} style={s.interrupted}>{sourceError}</Text>}</View>}</View>;
}
const useStyles = makeStyles(c => ({ row: { marginBottom: 28, paddingHorizontal: 22 }, userRow: { alignItems: 'flex-end' }, userBubble: { maxWidth: '90%', borderRadius: 23, borderBottomRightRadius: 7, backgroundColor: c.ink, paddingHorizontal: 17, paddingVertical: 13 }, assistantBubble: { paddingTop: 12 }, userText: { color: c.onInk, fontSize: 16, lineHeight: 24 }, assistantText: { color: c.onSurface, fontSize: 16, lineHeight: 26 }, assistantIdentity: { flexDirection: 'row', alignItems: 'center', gap: 8 }, assistantLabel: { color: c.secondaryText, fontSize: 12, fontWeight: '500' }, thinking: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 }, thinkingText: { fontSize: 14, color: c.secondaryText }, generatedImage: { width: '100%', aspectRatio: 1, borderRadius: 18, backgroundColor: c.surfaceSecondary, marginBottom: 10 }, imageFallback: { width: '100%', aspectRatio: 1, borderRadius: 18, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }, sourcesLabel: { color: c.muted, fontSize: 10, letterSpacing: 1.2, marginTop: 16, marginBottom: 8 }, sources: { gap: 8 }, source: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, backgroundColor: c.surfaceSecondary, paddingHorizontal: 12, borderRadius: 18 }, sourceText: { color: c.secondaryText, fontSize: 12 }, interrupted: { fontSize: 12, color: c.warning, marginTop: 8 } }));