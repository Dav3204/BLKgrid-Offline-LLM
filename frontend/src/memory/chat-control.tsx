import React from 'react';
import { Pressable, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useMemory } from './context';
import { makeStyles } from '@/src/theme';

export function ChatMemoryControl() {
  const memory = useMemory(); const router = useRouter(); const s = useStyles();
  if (!memory.ready) return null;
  return <Pressable testID="chat-memory-control" accessibilityRole="button" style={({ pressed }) => [s.row, pressed && s.dim]} onPress={() => router.push('/memory')}><Text testID="chat-memory-status" style={s.label}>{memory.error || memory.notice || (memory.enabled ? `Memory on · ${memory.items.length} saved details` : 'Memory is off · Personalize your replies')}</Text><Text style={s.link}>{memory.enabled ? 'Manage' : 'Set up'}</Text></Pressable>;
}
const useStyles = makeStyles(c => ({ row: { minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }, label: { flex: 1, color: c.secondaryText, fontSize: 11, lineHeight: 16 }, link: { color: c.onSurface, fontSize: 12 }, dim: { opacity: .6 } }));