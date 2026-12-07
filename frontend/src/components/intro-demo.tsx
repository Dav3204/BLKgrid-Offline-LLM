import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { makeStyles } from '@/src/theme';
import { Icon, IconProps } from './ui';

// A short looping preview of what the app does, played on the first screen before sign-in.
// The conversations are samples written for the preview, not live answers.
const scenes: { label: string; icon: IconProps['name']; sf: string; ask: string; reply: string }[] = [
  { label: 'Ask anything', icon: 'chatbubble-outline', sf: 'bubble.left', ask: 'Plan a quiet weekend in Lisbon', reply: 'Saturday: Alfama on foot, lunch by the river, sunset at a miradouro. Sunday: Belém in the morning, then the coast.' },
  { label: 'Works with no internet', icon: 'phone-portrait-outline', sf: 'iphone', ask: 'Summarise my meeting notes', reply: 'Three decisions, two open questions and one deadline: Friday. This ran on your phone. Nothing was sent anywhere.' },
  { label: 'Talk out loud', icon: 'mic-outline', sf: 'waveform', ask: '“What should I cook with eggs and spinach?”', reply: 'A spinach omelette takes five minutes. Want the steps read aloud?' },
  { label: 'Create and edit pictures', icon: 'image-outline', sf: 'photo', ask: 'Draw a lighthouse at dusk, then add a storm', reply: 'Done. The picture is saved on your phone, ready for the next change.' },
];
const TICK = 40; const HOLD = 55;
const length = (i: number) => scenes[i].ask.length + scenes[i].reply.length + HOLD;
const total = scenes.reduce((sum, _, i) => sum + length(i), 0);

export function IntroDemo() {
  const s = useStyles(); const [tick, setTick] = useState(0);
  useEffect(() => { const timer = setInterval(() => setTick(value => (value + 1) % total), TICK); return () => clearInterval(timer); }, []);
  let index = 0; let at = tick;
  while (at >= length(index)) { at -= length(index); index += 1; }
  const scene = scenes[index];
  const ask = scene.ask.slice(0, at); const reply = scene.reply.slice(0, Math.max(0, at - scene.ask.length));
  return <View testID="intro-demo" accessible accessibilityLabel={`Preview: ${scene.label}`} style={s.card}>
    <View style={s.header}><Icon name={scene.icon} sf={scene.sf} size={16} /><Text testID="intro-demo-label" style={s.label}>{scene.label}</Text><Text style={s.tag}>Preview</Text></View>
    <View style={s.ask}><Text style={s.askText}>{ask || ' '}</Text></View>
    <Text style={s.reply}>{reply}{at > scene.ask.length && reply.length < scene.reply.length ? ' ▍' : ''}</Text>
    <View style={s.dots}>{scenes.map((item, i) => <View key={item.label} style={[s.dot, i === index && s.dotOn]} />)}</View>
  </View>;
}
const useStyles = makeStyles(c => ({
  card: { height: 250, borderRadius: 28, padding: 18, backgroundColor: c.surfaceSecondary },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }, label: { flex: 1, color: c.onSurface, fontSize: 14, fontWeight: '600' }, tag: { color: c.muted, fontSize: 12 },
  ask: { alignSelf: 'flex-end', maxWidth: '88%', backgroundColor: c.surfaceTertiary, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, marginBottom: 12 }, askText: { color: c.onSurface, fontSize: 15, lineHeight: 21 },
  reply: { flex: 1, color: c.onSurface, fontSize: 15, lineHeight: 22 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' }, dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.surfaceTertiary }, dotOn: { backgroundColor: c.onSurface },
}));
