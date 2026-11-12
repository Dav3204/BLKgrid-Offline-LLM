import React from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { makeStyles } from '@/src/theme';
import { tap } from '@/src/haptics';

type Block = { type: 'code'; lang: string; text: string } | { type: 'heading'; level: number; text: string } | { type: 'item'; marker: string; text: string } | { type: 'quote'; text: string } | { type: 'rule' } | { type: 'paragraph'; text: string };

function parse(source: string): Block[] {
  const blocks: Block[] = []; const lines = source.replace(/\r\n/g, '\n').split('\n'); let paragraph: string[] = [];
  const flush = () => { if (paragraph.length) blocks.push({ type: 'paragraph', text: paragraph.join('\n') }); paragraph = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]; const fence = line.match(/^\s*```(\S*)/);
    if (fence) { flush(); const body: string[] = []; i++; while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]); blocks.push({ type: 'code', lang: fence[1], text: body.join('\n') }); continue; }
    const heading = line.match(/^(#{1,4})\s+(.*)$/); const item = line.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/); const quote = line.match(/^>\s?(.*)$/);
    if (heading) { flush(); blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] }); }
    else if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { flush(); blocks.push({ type: 'rule' }); }
    else if (item) { flush(); blocks.push({ type: 'item', marker: /\d/.test(item[1]) ? item[1].replace(')', '.') : '•', text: item[2] }); }
    else if (quote) { flush(); blocks.push({ type: 'quote', text: quote[1] }); }
    else if (!line.trim()) flush();
    else paragraph.push(line);
  }
  flush(); return blocks;
}

const inline = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|\*[^*\n]+\*)/g;

export function Markdown({ text, fontSize, testID }: { text: string; fontSize: number; testID?: string }) {
  const s = useStyles(); const body = { fontSize, lineHeight: Math.round(fontSize * 1.6) };
  const spans = (value: string) => value.split(inline).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <Text key={i} style={s.bold}>{part.slice(2, -2)}</Text>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <Text key={i} style={s.inlineCode}>{part.slice(1, -1)}</Text>;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) return <Text key={i} style={s.link} accessibilityRole="link" onPress={() => { Linking.openURL(link[2]).catch(() => {}); }}>{link[1]}</Text>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <Text key={i} style={s.italic}>{part.slice(1, -1)}</Text>;
    return part;
  });
  return <View testID={testID} style={s.root}>{parse(text).map((block, i) => {
    if (block.type === 'code') return <View key={i} style={s.codeBlock}>
      <View style={s.codeHeader}><Text style={s.codeLang}>{block.lang || 'code'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Copy code" hitSlop={10} onPress={() => { Clipboard.setStringAsync(block.text).catch(() => {}); tap(); }}><Text style={s.codeCopy}>Copy</Text></Pressable></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.codeScroll}><Text selectable style={s.code}>{block.text}</Text></ScrollView>
    </View>;
    if (block.type === 'heading') return <Text key={i} selectable accessibilityRole="header" style={[s.heading, { fontSize: fontSize + [8, 5, 3, 1][block.level - 1], marginTop: i ? 6 : 0 }]}>{spans(block.text)}</Text>;
    if (block.type === 'item') return <View key={i} style={s.item}><Text style={[s.text, body, s.marker]}>{block.marker}</Text><Text selectable style={[s.text, body, s.itemText]}>{spans(block.text)}</Text></View>;
    if (block.type === 'quote') return <View key={i} style={s.quote}><Text selectable style={[s.text, body, s.quoteText]}>{spans(block.text)}</Text></View>;
    if (block.type === 'rule') return <View key={i} style={s.rule} />;
    return <Text key={i} selectable style={[s.text, body]}>{spans(block.text)}</Text>;
  })}</View>;
}

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
const useStyles = makeStyles(c => ({
  root: { gap: 12 },
  text: { color: c.onSurface, fontWeight: '400' },
  bold: { fontWeight: '800', color: c.onSurface },
  italic: { fontStyle: 'italic' },
  link: { textDecorationLine: 'underline', color: c.onSurface },
  inlineCode: { fontFamily: mono, backgroundColor: c.surfaceTertiary, color: c.onSurface },
  heading: { color: c.onSurface, fontWeight: '700', letterSpacing: -.4 },
  item: { flexDirection: 'row', gap: 10, paddingLeft: 4, marginTop: -4 },
  marker: { color: c.secondaryText, minWidth: 14 },
  itemText: { flex: 1 },
  quote: { borderLeftWidth: 3, borderLeftColor: c.border, paddingLeft: 14 },
  quoteText: { color: c.secondaryText },
  rule: { height: 1, backgroundColor: c.divider, marginVertical: 4 },
  codeBlock: { backgroundColor: c.surfaceSecondary, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: c.subtleBorder },
  codeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.subtleBorder },
  codeLang: { color: c.secondaryText, fontSize: 12 },
  codeCopy: { color: c.onSurface, fontSize: 12, fontWeight: '500' },
  codeScroll: { padding: 14 },
  code: { fontFamily: mono, color: c.onSurface, fontSize: 13, lineHeight: 20 },
}));
