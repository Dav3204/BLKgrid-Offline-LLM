import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { usePrefs } from '@/src/state/prefs';
import { TERMS_UPDATED, TERMS_VERSION, termsSections, termsSummary } from '@/src/terms';
import { Glass, GlassButton, Icon } from '@/src/components/ui';
import { tap } from '@/src/haptics';

// Shown before first use until accepted; later readable from Settings.
export default function Terms() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter(); const { prefs, setPrefs } = usePrefs();
  const accepted = prefs.termsAccepted === TERMS_VERSION; const [checked, setChecked] = useState(false);
  const agree = () => { tap(); setPrefs({ termsAccepted: TERMS_VERSION, termsAcceptedAt: new Date().toISOString() }); router.replace('/'); };
  return <View testID="terms-screen" style={s.root}>
    <View style={[s.header, { paddingTop: insets.top + 8 }]}>{accepted && <GlassButton testID="terms-back" icon="chevron-back" sf="chevron.left" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />}</View>
    <ScrollView testID="terms-scroll" contentContainerStyle={s.content} showsVerticalScrollIndicator>
      <Text testID="terms-title" style={s.title}>Terms of Service</Text>
      <Text style={s.updated}>Last updated {TERMS_UPDATED}{prefs.termsAccepted && prefs.termsAccepted !== TERMS_VERSION ? ' · These terms have changed since you last agreed.' : ''}</Text>
      <Glass style={s.card}><Text style={s.cardTitle}>The important parts, up front</Text>{termsSummary.map((line, i) => <View key={line} testID={`terms-summary-${i}`} style={s.point}><View style={s.bullet} /><Text style={s.pointText}>{line}</Text></View>)}</Glass>
      <Text style={s.lead}>The full terms are below. Please read them.</Text>
      {termsSections.map(section => <View key={section.title} style={s.section}><Text accessibilityRole="header" style={s.sectionTitle}>{section.title}</Text>{section.body.map(paragraph => <Text key={paragraph} style={s.paragraph}>{paragraph}</Text>)}</View>)}
      {accepted && !!prefs.termsAcceptedAt && <Text testID="terms-accepted-note" style={s.updated}>You agreed to these terms on {new Date(prefs.termsAcceptedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}.</Text>}
    </ScrollView>
    {!accepted && <View style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>
      <Pressable testID="terms-checkbox" accessibilityRole="checkbox" accessibilityState={{ checked }} style={s.checkRow} onPress={() => { tap(); setChecked(v => !v); }}><View style={[s.check, checked && s.checkOn]}>{checked && <Icon name="checkmark" sf="checkmark" size={14} color={colors.onInk} />}</View><Text style={s.checkText}>I have read and agree to the Terms of Service, and I am old enough to use this app.</Text></Pressable>
      <Pressable testID="terms-agree" accessibilityRole="button" disabled={!checked} style={({ pressed }) => [s.button, !checked && s.disabled, pressed && s.pressed]} onPress={agree}><Text style={s.buttonText}>Agree and continue</Text></Pressable>
    </View>}
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, header: { minHeight: 16, paddingHorizontal: 16, paddingBottom: 4, flexDirection: 'row' },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 32 }, title: { color: c.onSurface, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2 }, updated: { color: c.secondaryText, fontSize: 13, lineHeight: 19, marginTop: 8 },
  card: { borderRadius: 26, padding: 20, marginTop: 24, gap: 12 }, cardTitle: { color: c.onSurface, fontSize: 17, fontWeight: '700', letterSpacing: -.3, marginBottom: 2 }, point: { flexDirection: 'row', gap: 12 }, bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.secondaryText, marginTop: 8 }, pointText: { flex: 1, color: c.onSurface, fontSize: 15, lineHeight: 22, fontWeight: '400' },
  lead: { color: c.secondaryText, fontSize: 14, marginTop: 28 }, section: { marginTop: 26 }, sectionTitle: { color: c.onSurface, fontSize: 17, fontWeight: '700', letterSpacing: -.3 }, paragraph: { color: c.secondaryText, fontSize: 15, lineHeight: 23, marginTop: 10, fontWeight: '400' },
  footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.subtleBorder, gap: 12 }, checkRow: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48 }, check: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }, checkOn: { backgroundColor: c.ink, borderColor: c.ink }, checkText: { flex: 1, color: c.onSurface, fontSize: 14, lineHeight: 20, fontWeight: '400' },
  button: { height: 56, borderRadius: 28, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }, buttonText: { color: c.onInk, fontSize: 17, fontWeight: '600' }, disabled: { opacity: .3 }, pressed: { opacity: .7 },
}));
