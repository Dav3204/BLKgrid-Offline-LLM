import React, { useEffect, useRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles } from '@/src/theme';
import { IconButton } from './ui';
export function Sheet({ visible, title, onClose, onDismiss, children, testID }: { visible: boolean; title: string; onClose: () => void; onDismiss?: () => void; children: React.ReactNode; testID: string }) {
  const s = useStyles(); const insets = useSafeAreaInsets();
  const wasVisible = useRef(visible); const dismissed = useRef(onDismiss);
  useEffect(() => { dismissed.current = onDismiss; }, [onDismiss]);
  useEffect(() => { const closing = wasVisible.current && !visible; wasVisible.current = visible; if (closing && Platform.OS !== 'ios') { const timer = setTimeout(() => dismissed.current?.(), 250); return () => clearTimeout(timer); } }, [visible]);
  return <Modal visible={visible} transparent animationType="fade" onDismiss={onDismiss} onRequestClose={onClose}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={s.overlay}><Pressable testID={`${testID}-backdrop`} accessibilityLabel="Close sheet" style={s.backdrop} onPress={onClose} /><View testID={testID} accessibilityViewIsModal style={[s.card, { paddingBottom: Math.max(insets.bottom, 20) }]}><View style={s.heading}><Text testID={`${testID}-title`} style={s.title}>{title}</Text><IconButton testID={`${testID}-close`} onPress={onClose} icon="close" sf="xmark" label="Close" /></View>{children}</View></KeyboardAvoidingView></Modal>;
}
const useStyles = makeStyles(c => ({ overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: c.backdrop }, backdrop: { flex: 1 }, card: { paddingHorizontal: 22, paddingTop: 18, backgroundColor: c.grouped, borderTopLeftRadius: 30, borderTopRightRadius: 30, maxHeight: '85%' }, heading: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 }, title: { fontSize: 21, fontWeight: '600', flex: 1, color: c.onSurface } }));