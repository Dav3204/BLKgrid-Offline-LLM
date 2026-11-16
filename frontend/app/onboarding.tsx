import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { usePrefs } from '@/src/state/prefs';
import { Answers, questions, recommend } from '@/src/recommend';
import { Glass, GlassButton, Icon, Notice } from '@/src/components/ui';
import { ModelDownload } from '@/src/components/model-download';
import { useLibrary } from '@/src/local/library';
import { tap } from '@/src/haptics';

const steps = (size: string) => [
  { title: 'Tap Download', body: `The ${size} model downloads straight into BLKgrid. Use Wi‑Fi if you can.` },
  { title: 'Wait for the bar to fill', body: 'Keep BLKgrid open while it downloads. Larger models can take several minutes.' },
  { title: 'Start chatting', body: 'The model is selected for you automatically. It works with no internet, even in airplane mode.' },
];

// First-run questionnaire that suggests an offline model and how to get it.
export default function Onboarding() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter(); const { setPrefs } = usePrefs();
  const [step, setStep] = useState(0); const [answers, setAnswers] = useState<Answers>({}); const [linkError, setLinkError] = useState('');
  const done = step >= questions.length; const question = questions[Math.min(step, questions.length - 1)]; const chosen = answers[question.id] || [];
  const result = done ? recommend(answers) : null; const library = useLibrary();
  const installed = !!result && library.models.some(m => m.fileName === result.model.fileName);
  const leave = (recommendedId?: string) => { setPrefs({ onboarded: true, ...(recommendedId && { recommendedId }), ...(result && answers.device && !answers.device.includes('unsure') && { memoryGb: result.memoryGb }) }); if (router.canGoBack()) router.back(); else router.replace('/chat/new'); };
  const toLibrary = () => { setPrefs({ onboarded: true, recommendedId: result!.model.id }); router.replace('/library'); };
  const toggle = (id: string) => { tap(); setAnswers(a => ({ ...a, [question.id]: question.multi ? (chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id]) : [id] })); };
  const openLink = (url: string) => { setLinkError(''); Linking.openURL(url).catch(() => setLinkError('Could not open the link. Check your connection and try again.')); };
  return <View testID="onboarding-screen" style={s.root}>
    <View style={[s.header, { paddingTop: insets.top + 8 }]}>
      {step > 0 ? <GlassButton testID="onboarding-back" icon="chevron-back" sf="chevron.left" label="Previous question" onPress={() => setStep(n => n - 1)} /> : <View style={s.space} />}
      <View style={s.progress} accessibilityLabel={done ? 'Your recommendation' : `Question ${step + 1} of ${questions.length}`}>{questions.map((q, i) => <View key={q.id} style={[s.bar, i < step || done ? s.barDone : i === step && s.barNow]} />)}</View>
      <Pressable testID="onboarding-skip" accessibilityRole="button" style={s.skip} onPress={() => leave(result?.model.id)}><Text style={s.skipText}>{done ? 'Done' : 'Skip'}</Text></Pressable>
    </View>
    {!done ? <>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Text style={s.kicker}>Question {step + 1} of {questions.length}</Text>
        <Text testID="onboarding-question" style={s.title}>{question.title}</Text><Text style={s.hint}>{question.hint}</Text>
        <View style={s.options} accessibilityRole={question.multi ? undefined : 'radiogroup'}>{question.options.map(option => { const on = chosen.includes(option.id); return <Pressable key={option.id} testID={`option-${question.id}-${option.id}`} accessibilityRole={question.multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} onPress={() => toggle(option.id)} style={({ pressed }) => pressed && s.pressed}>
          <Glass style={[s.option, on && s.optionOn]}><View style={s.flex}><Text style={s.optionLabel}>{option.label}</Text><Text style={s.optionDetail}>{option.detail}</Text></View><View style={[s.check, on && s.checkOn]}>{on && <Icon name="checkmark" sf="checkmark" size={13} color={colors.onInk} />}</View></Glass>
        </Pressable>; })}</View>
      </ScrollView>
      <View style={[s.footer, { paddingBottom: insets.bottom + 16 }]}><Pressable testID="onboarding-next" accessibilityRole="button" disabled={!chosen.length} style={({ pressed }) => [s.primary, !chosen.length && s.disabled, pressed && s.pressed]} onPress={() => { tap(); setStep(n => n + 1); }}><Text style={s.primaryText}>{step === questions.length - 1 ? 'See my model' : 'Continue'}</Text></Pressable></View>
    </> : <>
      <ScrollView testID="onboarding-result" contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Text style={s.kicker}>Your best fit</Text>
        <Text testID="recommended-model-name" style={s.title}>{result!.model.name}</Text>
        <Text style={s.hint}>{result!.model.good}</Text>
        <Glass style={s.card}>
          <View style={s.facts}><View style={s.fact}><Text style={s.factValue}>{result!.model.size}</Text><Text style={s.factLabel}>Download</Text></View><View style={s.fact}><Text style={s.factValue}>{result!.model.maker}</Text><Text style={s.factLabel}>Made by</Text></View><View style={s.fact}><Text style={s.factValue}>Free</Text><Text style={s.factLabel}>Open model</Text></View></View>
          {result!.why.map(reason => <View key={reason} style={s.why}><Icon name="checkmark" sf="checkmark" size={14} color={colors.secondaryText} /><Text style={s.whyText}>{reason}</Text></View>)}
          <Text style={s.requirement}>Works best on {result!.model.ram}.</Text>
        </Glass>
        <Text style={s.section}>How to get it</Text>
        {steps(result!.model.size).map((item, i) => <View key={item.title} testID={`download-step-${i + 1}`} style={s.step}><View style={s.stepNumber}><Text style={s.stepNumberText}>{i + 1}</Text></View><View style={s.flex}><Text style={s.stepTitle}>{item.title}</Text><Text style={s.stepBody}>{item.body}</Text></View></View>)}
        <Pressable testID="model-page-link" accessibilityRole="link" style={s.link} onPress={() => openLink(result!.model.page)}><Text style={s.linkText}>View the model page on Hugging Face</Text><Icon name="open-outline" sf="arrow.up.right" size={14} color={colors.secondaryText} /></Pressable>
        {!!result!.cloud && <Notice testID="cloud-suggestion" text={result!.cloud} />}
        {!!linkError && <Notice testID="link-error" text={linkError} error />}
      </ScrollView>
      <View style={[s.footer, { paddingBottom: insets.bottom + 16 }]}>
        <ModelDownload item={result!.model} primary />
        {installed ? <Pressable testID="onboarding-start-chatting" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={() => leave(result!.model.id)}><Text style={s.primaryText}>Start chatting</Text></Pressable>
          : <Pressable testID="import-after-download" accessibilityRole="button" style={({ pressed }) => [s.secondary, pressed && s.pressed]} onPress={toLibrary}><Text style={s.secondaryText}>I already have a model file</Text></Pressable>}
      </View>
    </>}
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12, paddingBottom: 8 }, space: { width: 44, height: 44 }, progress: { flex: 1, flexDirection: 'row', gap: 5 }, bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: c.surfaceTertiary }, barDone: { backgroundColor: c.ink }, barNow: { backgroundColor: c.secondaryText }, skip: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, skipText: { color: c.secondaryText, fontSize: 15 },
  content: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 24 }, kicker: { color: c.secondaryText, fontSize: 13 }, title: { color: c.onSurface, fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -1.1, marginTop: 10 }, hint: { color: c.secondaryText, fontSize: 16, lineHeight: 24, marginTop: 10 },
  options: { gap: 10, marginTop: 28 }, option: { borderRadius: 24, minHeight: 72, paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }, optionOn: { borderColor: c.borderStrong, borderWidth: 1.5 }, optionLabel: { color: c.onSurface, fontSize: 16, fontWeight: '600' }, optionDetail: { color: c.secondaryText, fontSize: 13, lineHeight: 18, marginTop: 3 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }, checkOn: { backgroundColor: c.ink, borderColor: c.ink },
  footer: { paddingHorizontal: 24, paddingTop: 10, gap: 8 }, primary: { height: 56, borderRadius: 28, backgroundColor: c.ink, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' }, primaryText: { color: c.onInk, fontSize: 16, fontWeight: '600' }, secondary: { height: 52, borderRadius: 26, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: c.onSurface, fontSize: 16, fontWeight: '500' }, disabled: { opacity: .3 },
  card: { borderRadius: 26, padding: 18, marginTop: 24, gap: 10 }, facts: { flexDirection: 'row', marginBottom: 8 }, fact: { flex: 1 }, factValue: { color: c.onSurface, fontSize: 17, fontWeight: '600' }, factLabel: { color: c.secondaryText, fontSize: 12, marginTop: 3 }, why: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, whyText: { flex: 1, color: c.onSurface, fontSize: 14, lineHeight: 20, fontWeight: '400' }, requirement: { color: c.secondaryText, fontSize: 12, marginTop: 4 },
  section: { color: c.onSurface, fontSize: 20, fontWeight: '700', letterSpacing: -.5, marginTop: 34, marginBottom: 6 }, step: { flexDirection: 'row', gap: 14, marginTop: 18 }, stepNumber: { width: 30, height: 30, borderRadius: 15, backgroundColor: c.surfaceTertiary, alignItems: 'center', justifyContent: 'center' }, stepNumberText: { color: c.onSurface, fontSize: 14, fontWeight: '600' }, stepTitle: { color: c.onSurface, fontSize: 16, fontWeight: '600' }, stepBody: { color: c.secondaryText, fontSize: 14, lineHeight: 21, marginTop: 4 },
  link: { flexDirection: 'row', gap: 6, minHeight: 44, alignItems: 'center', marginTop: 20 }, linkText: { color: c.onSurface, fontSize: 14, textDecorationLine: 'underline' }, pressed: { opacity: .65 },
}));
