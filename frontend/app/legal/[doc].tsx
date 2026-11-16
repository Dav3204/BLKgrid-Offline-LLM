import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles } from '@/src/theme';
import { LegalDocId, TERMS_UPDATED, documents } from '@/src/terms';
import { Glass, ScreenHeader } from '@/src/components/ui';

// Read-only view of any legal document.
export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>(); const s = useStyles(); const insets = useSafeAreaInsets(); const router = useRouter();
  const item = documents[doc as LegalDocId] || documents.terms;
  return <View style={s.root}>
    <ScreenHeader testID="legal" title={item.title} onBack={() => router.canGoBack() ? router.back() : router.replace('/')} top={insets.top} />
    <ScrollView testID="legal-screen" contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 40 }]}>
      <Text testID="legal-title" style={s.title}>{item.title}</Text><Text style={s.updated}>Last updated {TERMS_UPDATED}</Text>
      <Glass style={s.card}><Text style={s.cardTitle}>In short</Text>{item.summary.map(line => <View key={line} style={s.point}><View style={s.bullet} /><Text style={s.pointText}>{line}</Text></View>)}</Glass>
      {item.sections.map(section => <View key={section.title} style={s.section}><Text accessibilityRole="header" style={s.sectionTitle}>{section.title}</Text>{section.body.map(paragraph => <Text key={paragraph} style={s.paragraph}>{paragraph}</Text>)}</View>)}
    </ScrollView>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, content: { paddingHorizontal: 24, paddingTop: 12 }, title: { color: c.onSurface, fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -1.1 }, updated: { color: c.secondaryText, fontSize: 13, marginTop: 8 },
  card: { borderRadius: 26, padding: 20, marginTop: 22, gap: 12 }, cardTitle: { color: c.onSurface, fontSize: 17, fontWeight: '700' }, point: { flexDirection: 'row', gap: 12 }, bullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.secondaryText, marginTop: 8 }, pointText: { flex: 1, color: c.onSurface, fontSize: 15, lineHeight: 22, fontWeight: '400' },
  section: { marginTop: 26 }, sectionTitle: { color: c.onSurface, fontSize: 17, fontWeight: '700', letterSpacing: -.3 }, paragraph: { color: c.secondaryText, fontSize: 15, lineHeight: 23, marginTop: 10, fontWeight: '400' },
}));
