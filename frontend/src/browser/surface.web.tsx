import React, { useImperativeHandle } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { makeStyles } from '@/src/theme';
import { Icon } from '@/src/components/ui';
import type { BrowserSurfaceProps } from './surface-types';

export default function BrowserSurface({ ref, url, onError }: BrowserSurfaceProps) {
  const s = useStyles();
  useImperativeHandle(ref, () => ({ back: () => {}, forward: () => {}, reload: () => {}, extract: () => onError('Page reading is available in the phone app. In this preview, open the site and paste an excerpt.') }));
  return <View testID="browser-preview-fallback" style={s.root}>
    <Icon name="globe-outline" sf="globe" size={38} />
    <Text testID="browser-preview-title" style={s.title}>Browse on your phone</Text>
    <Text testID="browser-preview-note" style={s.note}>The installed app opens websites here. This preview opens a separate browser tab instead, with its own sign-ins and cookies.</Text>
    <Text testID="browser-preview-url" style={s.url} numberOfLines={3}>{url}</Text>
    <Pressable testID="browser-open-preview" accessibilityRole="button" style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={() => { Linking.openURL(url).catch(() => onError('Could not open your browser.')); }}><Text style={s.label}>Open website</Text></Pressable>
    <Text testID="browser-preview-paste-note" style={s.note}>Return here and tap Paste an excerpt to use selected text in a chat. No page is read automatically.</Text>
  </View>;
}
const useStyles = makeStyles(c => ({ root: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 18 }, title: { fontSize: 24, color: c.onSurface }, note: { fontSize: 14, lineHeight: 21, color: c.secondaryText, textAlign: 'center' }, url: { fontSize: 13, color: c.muted, textAlign: 'center' }, button: { backgroundColor: c.ink, borderRadius: 26, minHeight: 52, paddingHorizontal: 24, justifyContent: 'center' }, label: { fontSize: 16, color: c.onInk }, pressed: { opacity: .6 } }));