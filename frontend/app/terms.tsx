import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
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
  const [expanded, setExpanded] = useState<string | null>(null); const [more, setMore] = useState(false);
  const [age, setAge] = useState<'adult' | 'teen' | 'child' | null>(null); const [guardian, setGuardian] = useState('');
  const canAgree = checked && (age === 'adult' || (age === 'teen' && guardian.trim().length >= 2));
  const agree = () => { tap(); if (!canAgree) return; setPrefs({ termsAccepted: TERMS_VERSION, termsAcceptedAt: new Date().toISOString(), ageGroup: age as 'adult' | 'teen', guardianName: age === 'teen' ? guardian.trim() : null }); router.replace('/'); };
  return <View testID="terms-screen" style={s.root}>
    <View style={[s.header, { paddingTop: insets.top + 8 }]}>{accepted && <GlassButton testID="terms-back" icon="chevron-back" sf="chevron.left" label="Back" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />}</View>
    <ScrollView testID="terms-scroll" contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text testID="terms-title" style={s.title}>Terms of Service</Text>
      <Text style={s.updated}>Last updated {TERMS_UPDATED}{prefs.termsAccepted && prefs.termsAccepted !== TERMS_VERSION ? ' · These terms have changed since you last agreed.' : ''}</Text>
      <Glass style={s.card}><Text testID="terms-summary-heading" style={s.cardTitle}>Before we begin</Text>{(more ? termsSummary : termsSummary.slice(0, 3)).map((line, i) => <View key={line} testID={`terms-summary-${i}`} style={s.point}><View style={s.bullet} /><Text style={s.pointText}>{line}</Text></View>)}<Pressable testID="terms-summary-toggle" accessibilityRole="button" accessibilityState={{ expanded: more }} style={s.doc} onPress={() => setMore(value => !value)}><Text style={s.docText}>{more ? 'Show less' : 'More key details'}</Text><Icon name={more ? 'chevron-up' : 'chevron-down'} sf={more ? 'chevron.up' : 'chevron.down'} size={13} color={colors.muted} /></Pressable></Glass>
      {!accepted && <View testID="age-gate" style={s.age}>
        <Text accessibilityRole="header" style={s.sectionTitle}>Who is using BLKgrid?</Text>
        <View accessibilityRole="radiogroup" style={s.ageOptions}>{([['adult', 'I’m 18 or older'], ['teen', 'I’m 13 to 17'], ['child', 'I’m under 13']] as const).map(([id, label]) => <Pressable key={id} testID={`age-${id}`} accessibilityRole="radio" accessibilityState={{ checked: age === id }} style={[s.ageOption, age === id && s.ageOn]} onPress={() => { tap(); setAge(id); setChecked(false); }}><View style={[s.radio, age === id && s.checkOn]} /><Text style={s.docText}>{label}</Text></Pressable>)}</View>
        {age === 'child' && <Text testID="age-blocked" style={s.blocked}>Sorry, BLKgrid can’t be used by anyone under 13.</Text>}
        {age === 'teen' && <View testID="guardian-form"><Text style={s.paragraph}>Please hand the phone to your parent or guardian. They need to read these terms and the Children and Teens Policy, then enter their name to agree for you.</Text><TextInput testID="guardian-name" style={s.guardian} value={guardian} onChangeText={setGuardian} placeholder="Parent or guardian’s full name" placeholderTextColor={colors.muted} autoCapitalize="words" autoCorrect={false} maxLength={80} /></View>}
      </View>}
      <Text testID="terms-full-label" style={s.lead}>Read the full terms by section. This summary does not replace them.</Text>
      <View style={s.docs}>{termsSections.map((section, index) => <View key={section.title}><Pressable testID={`terms-section-${index}`} accessibilityRole="button" accessibilityState={{ expanded: expanded === section.title }} style={s.doc} onPress={() => setExpanded(current => current === section.title ? null : section.title)}><Text style={[s.docText, { flex: 1 }]}>{section.title}</Text><Icon name={expanded === section.title ? 'chevron-up' : 'chevron-down'} sf={expanded === section.title ? 'chevron.up' : 'chevron.down'} size={13} color={colors.muted} /></Pressable>{expanded === section.title && <View testID={`terms-section-body-${index}`} style={s.section}>{section.body.map((paragraph, n) => <Text testID={`terms-paragraph-${index}-${n}`} key={paragraph} style={s.paragraph}>{paragraph}</Text>)}</View>}</View>)}</View>
      <View style={s.docs}>{([['privacy', 'Privacy Policy'], ['cookies', 'Cookie Policy'], ['billing', 'Billing and Refund Policy'], ['children', 'Children and Teens Policy']] as const).map(([id, label]) => <Pressable key={id} testID={`terms-link-${id}`} accessibilityRole="link" style={s.doc} onPress={() => router.push(`/legal/${id}`)}><Text style={s.docText}>{label}</Text><Icon name="chevron-forward" sf="chevron.right" size={13} color={colors.muted} /></Pressable>)}</View>
      {accepted && !!prefs.termsAcceptedAt && <Text testID="terms-accepted-note" style={s.updated}>{prefs.ageGroup === 'teen' && prefs.guardianName ? `${prefs.guardianName} agreed to these terms as parent or guardian` : 'You agreed to these terms'} on {new Date(prefs.termsAcceptedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}.</Text>}
    </ScrollView>
    {!accepted && (age === 'adult' || age === 'teen') && <View style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>
      <Pressable testID="terms-checkbox" accessibilityRole="checkbox" accessibilityState={{ checked }} style={s.checkRow} onPress={() => { tap(); setChecked(v => !v); }}><View style={[s.check, checked && s.checkOn]}>{checked && <Icon name="checkmark" sf="checkmark" size={14} color={colors.onInk} />}</View><Text style={s.checkText}>{age === 'teen' ? 'I am this teen’s parent or legal guardian. I have read and agree to the Terms of Service and the Privacy, Cookie, Billing and Refund, and Children and Teens policies on their behalf, and I allow them to use BLKgrid.' : 'I am 18 or older and I have read and agree to the Terms of Service and the Privacy, Cookie, and Billing and Refund policies.'}</Text></Pressable>
      <Pressable testID="terms-agree" accessibilityRole="button" disabled={!canAgree} style={({ pressed }) => [s.button, !canAgree && s.disabled, pressed && s.pressed]} onPress={agree}><Text style={s.buttonText}>Agree and continue</Text></Pressable>
    </View>}
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, header: { minHeight: 16, paddingHorizontal: 16, paddingBottom: 4, flexDirection: 'row' },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 32 }, title: { color: c.onSurface, fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2 }, updated: { color: c.secondaryText, fontSize: 13, lineHeight: 19, marginTop: 8 },
  card: { borderRadius: 26, padding: 20, marginTop: 24, gap: 12 }, cardTitle: { color: c.onSurface, fontSize: 17, fontWeight: '700', letterSpacing: -.3, marginBottom: 2 }, point: { flexDirection: 'row', gap: 12 }, bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.secondaryText, marginTop: 8 }, pointText: { flex: 1, color: c.onSurface, fontSize: 15, lineHeight: 22, fontWeight: '400' },
  docs: { marginTop: 28, borderRadius: 22, backgroundColor: c.surfaceSecondary, overflow: 'hidden' }, doc: { minHeight: 54, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: c.subtleBorder }, docText: { color: c.onSurface, fontSize: 15, fontWeight: '500' },
  age: { marginTop: 30 }, ageOptions: { gap: 8, marginTop: 14 }, ageOption: { minHeight: 54, borderRadius: 18, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surfaceSecondary, borderWidth: 2, borderColor: c.surfaceSecondary }, ageOn: { borderColor: c.borderStrong }, radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: c.border }, blocked: { color: c.error, fontSize: 15, lineHeight: 22, marginTop: 14 }, guardian: { height: 54, borderRadius: 18, backgroundColor: c.surfaceTertiary, color: c.onSurface, fontSize: 16, paddingHorizontal: 16, marginTop: 14 },
  lead: { color: c.secondaryText, fontSize: 14, marginTop: 28, lineHeight: 21 }, section: { paddingHorizontal: 18, paddingBottom: 20 }, sectionTitle: { color: c.onSurface, fontSize: 17, fontWeight: '600', letterSpacing: -.3 }, paragraph: { color: c.secondaryText, fontSize: 15, lineHeight: 23, marginTop: 10, fontWeight: '400' },
  footer: { paddingHorizontal: 24, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.subtleBorder, gap: 12 }, checkRow: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48 }, check: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }, checkOn: { backgroundColor: c.ink, borderColor: c.ink }, checkText: { flex: 1, color: c.onSurface, fontSize: 14, lineHeight: 20, fontWeight: '400' },
  button: { height: 56, borderRadius: 28, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }, buttonText: { color: c.onInk, fontSize: 17, fontWeight: '600' }, disabled: { opacity: .3 }, pressed: { opacity: .7 },
}));
