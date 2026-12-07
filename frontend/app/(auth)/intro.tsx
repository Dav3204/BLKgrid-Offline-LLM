import React, { useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles } from '@/src/theme';
import { usePrefs } from '@/src/state/prefs';
import { Glass, Icon, IconProps } from '@/src/components/ui';
import { tap } from '@/src/haptics';
import { IntroDemo } from '@/src/components/intro-demo';

const pages: { title: string; body: string; icon?: IconProps['name']; sf?: string }[] = [
  { title: 'Meet BLKgrid.', body: 'A calm, private place to ask, write and think with AI.' },
  { title: 'Runs on your phone.', body: 'Download an open model once and chat offline. Nothing leaves your device.', icon: 'phone-portrait-outline', sf: 'iphone' },
  { title: 'Your keys, your cloud.', body: 'Two built-in models, GPT Mini and Gemini Flash, are free every day. With Premium you can also connect your own OpenAI, Anthropic, Gemini or Perplexity key, billed to you by that company.', icon: 'key-outline', sf: 'key' },
];

// Shown once, the first time the app is opened.
export default function Intro() {
  const s = useStyles(); const insets = useSafeAreaInsets(); const router = useRouter(); const { width } = useWindowDimensions(); const { setPrefs } = usePrefs();
  const [page, setPage] = useState(0); const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const finish = () => { setPrefs({ introSeen: true }); router.replace('/'); };
  const next = () => { tap(); if (page === pages.length - 1) finish(); else scroll.current?.scrollTo({ x: (page + 1) * width, animated: true }); };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.max(0, Math.min(pages.length - 1, Math.round(e.nativeEvent.contentOffset.x / width))));
  return <View testID="intro-screen" style={[s.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 }]}>
    <View style={s.top}><Pressable testID="intro-skip" accessibilityRole="button" style={s.skip} onPress={finish}><Text style={s.skipText}>Skip</Text></Pressable></View>
    <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32} style={s.flex}>
      {pages.map((item, i) => <View key={item.title} testID={`intro-page-${i}`} style={[s.page, { width }]}>
        {item.icon ? <Glass style={s.badge}><Icon name={item.icon} sf={item.sf!} size={34} /></Glass> : <IntroDemo />}
        <Text style={s.title}>{item.title}</Text><Text style={s.body}>{item.body}</Text>
      </View>)}
    </ScrollView>
    <View style={s.dots}>{pages.map((item, i) => <View key={item.title} style={[s.dot, i === page && s.dotActive]} />)}</View>
    <Pressable testID="intro-continue" accessibilityRole="button" style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={next}><Text style={s.buttonText}>{page === pages.length - 1 ? 'Get started' : 'Continue'}</Text></Pressable>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, flex: { flex: 1 }, top: { alignItems: 'flex-end', paddingHorizontal: 16 }, skip: { minHeight: 44, minWidth: 60, alignItems: 'center', justifyContent: 'center' }, skipText: { color: c.secondaryText, fontSize: 15 },
  page: { justifyContent: 'center', paddingHorizontal: 32, gap: 18 }, badge: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: c.onSurface, fontSize: 36, lineHeight: 42, fontWeight: '700', letterSpacing: -1.3, marginTop: 20 }, body: { color: c.secondaryText, fontSize: 17, lineHeight: 26 },
  dots: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginBottom: 24 }, dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.surfaceTertiary }, dotActive: { width: 22, backgroundColor: c.ink },
  button: { height: 56, borderRadius: 28, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginHorizontal: 24 }, buttonText: { color: c.onInk, fontSize: 17, fontWeight: '600' }, pressed: { opacity: .7 },
}));
