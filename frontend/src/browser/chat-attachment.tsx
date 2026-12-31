import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon, IconButton } from '@/src/components/ui';
import { makeStyles, useTheme } from '@/src/theme';
import type { WebContext } from './context';

export function ChatWebAttachment({ page, local, disabled, onBrowse, onRemove }: { page: WebContext | null; local: boolean; disabled: boolean; onBrowse: () => void; onRemove: () => void }) {
  const s = useStyles(); const { colors } = useTheme();
  return <View style={s.wrap}>
    {page ? <View testID="chat-web-attachment" style={s.card}><Icon name="globe-outline" sf="globe" size={18} /><View style={s.copy}><Text testID="chat-web-title" style={s.title} numberOfLines={1}>{page.title}</Text><Text testID="chat-web-detail" style={s.detail} numberOfLines={2}>{new URL(page.url).hostname} · {local ? 'Read on this device' : 'Sent to your AI provider'} for this reply</Text></View><IconButton testID="chat-web-remove" icon="close" sf="xmark" label="Remove web excerpt" disabled={disabled} onPress={onRemove} /></View>
      : <Pressable testID="chat-browse-button" accessibilityRole="button" disabled={disabled} style={({ pressed }) => [s.browse, (pressed || disabled) && s.dim]} onPress={onBrowse}><Icon name="globe-outline" sf="globe" size={16} color={colors.secondaryText} /><Text style={s.browseLabel}>Search the web</Text><Text testID="chat-browse-status" style={s.status}>Off until you open it</Text></Pressable>}
  </View>;
}
const useStyles = makeStyles(c => ({ wrap: { marginBottom: 6 }, card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 4, paddingVertical: 6, borderRadius: 20, backgroundColor: c.surfaceSecondary }, copy: { flex: 1 }, title: { color: c.onSurface, fontSize: 13 }, detail: { color: c.secondaryText, fontSize: 11, lineHeight: 16, marginTop: 3 }, browse: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 7, paddingHorizontal: 10, flexWrap: 'wrap' }, browseLabel: { color: c.secondaryText, fontSize: 12 }, status: { color: c.muted, fontSize: 11, marginLeft: 'auto' }, dim: { opacity: .5 } }));