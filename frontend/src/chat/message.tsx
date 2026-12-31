import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { ChatMessage } from '@/src/local/types';
import { useAuth } from '@/src/auth/auth-context';
import { API_URL } from '@/src/config';
import { makeStyles, useTheme } from '@/src/theme';
import { Icon, IconButton, Orb } from '@/src/components/ui';
import { Markdown } from '@/src/components/markdown';
import { tap } from '@/src/haptics';
import { deviceImageBase64, isDeviceImage, pictureUri } from './device-images';
import { CONTACT_EMAIL } from '@/src/terms';
import { useRouter } from 'expo-router';
import { isWebsite } from '@/src/browser/urls';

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

// A picture made with the user's own OpenAI key: read from this device, never from our servers.
function DeviceImage({ id, onEdit }: { id: string; onEdit?: () => void }) {
  const s = useStyles(); const { colors } = useTheme(); const [uri, setUri] = useState<string | null | undefined>(undefined);
  useEffect(() => { let alive = true; deviceImageBase64(id).then(data => { if (alive) setUri(data ? pictureUri(data) : null); }).catch(() => { if (alive) setUri(null); }); return () => { alive = false; }; }, [id]);
  if (uri === undefined) return <View testID="loading-device-image" style={s.imageFallback}><ActivityIndicator /></View>;
  if (uri === null) return <View testID="missing-device-image" style={[s.imageFallback, s.missing]}><Text style={s.sourceText}>This picture is kept only on the device that made it.</Text></View>;
  return <View>
    <Image testID="generated-device-image" source={{ uri }} style={s.generatedImage} contentFit="contain" accessibilityLabel="AI generated image" />
    {onEdit && <Pressable testID="edit-image" accessibilityRole="button" accessibilityLabel="Edit this picture" style={({ pressed }) => [s.edit, pressed && s.pressedEdit]} onPress={onEdit}><Icon name="color-wand-outline" sf="wand.and.stars" size={15} color={colors.onSurface} /><Text style={s.editText}>Edit</Text></Pressable>}
  </View>;
}

const sizes = [15, 16, 18];
export function MessageRow({ message, working, textSize, onRegenerate, onEditImage, onSpeak, speaking }: { message: ChatMessage; working: boolean; textSize: number; onRegenerate?: () => void; onEditImage?: (id: string) => void; onSpeak?: (message: ChatMessage) => void; speaking?: boolean }) {
  const s = useStyles(); const { colors } = useTheme(); const [sourceError, setSourceError] = useState(''); const [copied, setCopied] = useState(false); const router = useRouter();
  const user = message.role === 'user'; const fontSize = sizes[textSize] ?? 16;
  const copy = () => { Clipboard.setStringAsync(message.content).then(() => { setCopied(true); tap(); setTimeout(() => setCopied(false), 1600); }).catch(() => {}); };
  if (user) return <View testID={`message-${message.id}`} style={[s.row, s.userRow]}><View style={s.userBubble}><Text testID={`message-content-${message.id}`} selectable style={[s.userText, { fontSize, lineHeight: Math.round(fontSize * 1.5) }]}>{message.content}</Text>{message.web_context_used && <Text testID={`message-web-context-${message.id}`} style={s.sourcesLabel}>Web excerpt used · excerpt not saved</Text>}</View></View>;
  return <View testID={`message-${message.id}`} style={s.row}>
    {message.image_id && (isDeviceImage(message.image_id) ? <DeviceImage id={message.image_id} onEdit={onEditImage && !working ? () => onEditImage(message.image_id!) : undefined} /> : <GeneratedImage id={message.image_id} />)}
    {!!message.content && <Markdown testID={`message-content-${message.id}`} text={message.content} fontSize={fontSize} />}
    {/* The BLKgrid circle pulses for as long as the model is writing. */}
    {working && <View testID={`thinking-${message.id}`} accessibilityLabel="The model is writing" style={[s.thinking, !!message.content && s.thinkingAfter]}><Orb size={message.content ? 16 : 22} pulse /></View>}
    {message.failed && <Text testID={`message-interrupted-${message.id}`} style={s.interrupted}>Reply interrupted</Text>}
    {!!message.citations?.length && <View><Text testID={`sources-label-${message.id}`} style={s.sourcesLabel}>Sources</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.sources}>{message.citations.map((url, n) => <Pressable testID={`source-${message.id}-${n}`} key={`${url}-${n}`} style={s.source} onPress={() => { if (isWebsite(url)) router.push({ pathname: '/browser', params: { url } }); else setSourceError('This source is not a secure website.'); }}><Icon name="globe-outline" sf="globe" size={13} color={colors.secondaryText} /><Text style={s.sourceText}>{n + 1}. {url.replace(/^https?:\/\//, '').split('/')[0]}</Text></Pressable>)}</ScrollView>{!!sourceError && <Text testID={`source-error-${message.id}`} style={s.interrupted}>{sourceError}</Text>}</View>}
    {!working && !!message.content && <View style={s.actions}>
      <IconButton testID={`copy-message-${message.id}`} icon={copied ? 'checkmark' : 'copy-outline'} sf={copied ? 'checkmark' : 'doc.on.doc'} label={copied ? 'Copied' : 'Copy reply'} size={17} color={colors.secondaryText} onPress={copy} />
      {onSpeak && <IconButton testID={`speak-message-${message.id}`} icon={speaking ? 'stop-circle-outline' : 'volume-medium-outline'} sf={speaking ? 'stop.circle' : 'speaker.wave.2'} label={speaking ? 'Stop reading' : 'Read aloud'} size={17} color={speaking ? colors.onSurface : colors.secondaryText} onPress={() => onSpeak(message)} />}
      <IconButton testID={`report-message-${message.id}`} icon="flag-outline" sf="flag" label="Report this answer" size={17} color={colors.secondaryText} onPress={() => { Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Report an AI answer')}&body=${encodeURIComponent(`What is wrong with this answer:\n\n\n--- The answer ---\n${message.content.slice(0, 1500)}`)}`).catch(() => {}); }} />
      {onRegenerate && <IconButton testID="regenerate-message" icon="refresh-outline" sf="arrow.clockwise" label="Regenerate reply" size={17} color={colors.secondaryText} onPress={onRegenerate} />}
    </View>}
  </View>;
}
const useStyles = makeStyles(c => ({ row: { marginBottom: 26, paddingHorizontal: 20 }, userRow: { alignItems: 'flex-end' }, userBubble: { maxWidth: '86%', borderRadius: 24, backgroundColor: c.surfaceTertiary, paddingHorizontal: 18, paddingVertical: 12 }, userText: { color: c.onSurface, fontWeight: '400' }, thinking: { height: 32, justifyContent: 'center', alignItems: 'flex-start' }, thinkingAfter: { marginTop: 6 }, generatedImage: { width: '100%', aspectRatio: 1, borderRadius: 20, backgroundColor: c.surfaceSecondary, marginBottom: 12 }, imageFallback: { width: '100%', aspectRatio: 1, borderRadius: 20, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }, sourcesLabel: { color: c.secondaryText, fontSize: 12, marginTop: 16, marginBottom: 8 }, sources: { gap: 8 }, source: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, backgroundColor: c.surfaceSecondary, paddingHorizontal: 14, borderRadius: 22 }, sourceText: { color: c.secondaryText, fontSize: 12 }, interrupted: { fontSize: 12, color: c.warning, marginTop: 8 }, actions: { flexDirection: 'row', marginTop: 4, marginLeft: -12 }, missing: { paddingHorizontal: 24 }, edit: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 7, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: c.surfaceSecondary, marginBottom: 12 }, editText: { color: c.onSurface, fontSize: 14, fontWeight: '500' }, pressedEdit: { opacity: .6 } }));
