import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { ChatSummary, useChats } from '@/src/chat/use-chats';
import { Glass, Icon, IconButton, IconProps } from './ui';
import { tap } from '@/src/haptics';

export type MenuTarget = 'data' | 'library' | 'onboarding' | 'keys' | 'settings' | 'import' | 'paywall' | 'browser' | 'memory';
const links: { id: MenuTarget; label: string; icon: IconProps['name']; sf: string }[] = [
  { id: 'browser', label: 'Browse & websites', icon: 'globe-outline', sf: 'globe' },
  { id: 'library', label: 'Models', icon: 'download-outline', sf: 'arrow.down.circle' },
  { id: 'memory', label: 'Memory', icon: 'sparkles-outline', sf: 'sparkles' },
  { id: 'paywall', label: 'Premium', icon: 'star-outline', sf: 'star' },
  { id: 'settings', label: 'Settings', icon: 'settings-outline', sf: 'gearshape' },
];

// The three-line button slides this panel out from the left edge: destinations, then the full chat history in one scroll.
export function SideMenu({ visible, onClose, currentId, onNewChat, onOpenChat, onNavigate, onDeletedCurrent }: { visible: boolean; onClose: () => void; currentId: string | null; onNewChat: () => void; onOpenChat: (id: string) => void; onNavigate: (target: MenuTarget) => void; onDeletedCurrent: () => void }) {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const { width } = useWindowDimensions();
  const { user, localOnly, offlineSession } = useAuth(); const chats = useChats(visible);
  const swipe = useMemo(() => PanResponder.create({ onMoveShouldSetPanResponder: (_, g) => g.dx < -18 && Math.abs(g.dy) < 28, onPanResponderRelease: (_, g) => { if (g.dx < -45) onClose(); } }), [onClose]);
  const [search, setSearch] = useState(''); const [previousVisible, setPreviousVisible] = useState(visible);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const panel = Math.min(width * 0.86, 340);
  if (previousVisible !== visible) { setPreviousVisible(visible); if (visible) { setSearch(''); setError(''); } }
  const { refetch } = chats;
  useEffect(() => {
    if (visible && !localOnly && !offlineSession && user) void refetch();
  }, [visible, refetch, localOnly, offlineSession, user]);
  const remove = async (id: string) => { setBusy(true); setError(''); try { await chats.remove(id); if (id === currentId) onDeletedCurrent(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };
  const filtered = chats.all.filter(c => `${c.title} ${c.last_preview}`.toLowerCase().includes(search.toLowerCase()));
  // Press and hold a chat to delete it, confirmed with the system alert.
  const askDelete = (item: ChatSummary) => {
    tap();
    if (Platform.OS === 'web') { if (window.confirm(`Delete “${item.title}”?`)) void remove(item.id); return; }
    Alert.alert('Delete chat?', `“${item.title}” will be permanently deleted.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { void remove(item.id); } }]);
  };
  const chatRow = (item: ChatSummary) => <Pressable key={item.id} testID={`conversation-row-${item.id}`} accessibilityRole="button" accessibilityHint="Press and hold to delete" disabled={busy} style={({ pressed }) => [s.chatBody, item.id === currentId && s.current, pressed && s.pressed]} onPress={() => { tap(); onOpenChat(item.id); }} onLongPress={() => askDelete(item)}>
    <Text testID={`conversation-title-${item.id}`} style={s.chatTitle} numberOfLines={1}>{item.title}</Text>
  </Pressable>;
  return <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
    <View style={s.backdrop}><Pressable testID="side-menu-backdrop" accessibilityLabel="Close menu" style={s.fill} onPress={onClose} /></View>
    <View testID="side-menu-swipe-area" {...swipe.panHandlers} style={[s.panelWrap, { width: panel }]}>
      <Glass solid testID="side-menu" accessibilityViewIsModal style={[s.panel, { paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom, 10) }]}>
        <ScrollView testID="history-list" style={s.fill} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <IconButton testID="side-menu-close" icon="close" sf="xmark" label="Close menu" onPress={onClose} />
          <Pressable testID="menu-new-chat" accessibilityRole="button" style={({ pressed }) => [s.newChat, pressed && s.pressed]} onPress={() => { tap(); onNewChat(); }}><Icon name="create-outline" sf="square.and.pencil" size={19} color={colors.onInk} /><Text style={s.newChatText}>New chat</Text></Pressable>
          {links.map(link => <Pressable key={link.id} testID={`menu-${link.id}`} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && s.pressed]} onPress={() => { tap(); onNavigate(link.id); }}><Icon name={link.icon} sf={link.sf} size={20} /><Text style={s.rowLabel}>{link.label}</Text></Pressable>)}
          <Text testID="history-title" style={s.recentLabel}>History</Text>
          {chats.all.length > 5 && <View style={s.search}><Icon name="search-outline" sf="magnifyingglass" size={17} color={colors.muted} /><TextInput testID="search-conversations" style={s.searchInput} placeholder="Search chats" placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} /></View>}
          {!!(error || chats.error) && <Text testID="chats-error" style={s.error}>{error || chats.error!.message}</Text>}
          {chats.loading ? <ActivityIndicator testID="chats-loading" color={colors.onSurface} style={s.loading} /> : filtered.length ? filtered.map(c => chatRow(c)) : <Text testID="history-empty" style={s.empty}>{search ? 'No chats match your search.' : 'Your chats will appear here.'}</Text>}
          {filtered.length > 0 && <Text testID="history-hint" style={s.hint}>Press and hold a chat to delete it.</Text>}
        </ScrollView>
        <Pressable testID="menu-account" accessibilityRole="button" style={({ pressed }) => [s.account, pressed && s.pressed]} onPress={() => onNavigate('settings')}><View style={s.avatar}><Text style={s.avatarText}>{(user?.name || 'G').slice(0, 1).toUpperCase()}</Text></View><View style={s.fill}><Text testID="menu-account-name" style={s.rowLabel} numberOfLines={1}>{user?.name || 'Guest'}</Text><Text style={s.chatMeta} numberOfLines={1}>{localOnly ? 'On-device only' : user?.email || 'Guest session'}</Text></View></Pressable>
      </Glass>
    </View>
  </Modal>;
}
const useStyles = makeStyles(c => ({
  fill: { flex: 1 }, backdrop: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.backdrop },
  panelWrap: { position: 'absolute', left: 0, top: 0, bottom: 0 }, panel: { flex: 1, borderRadius: 0, borderTopRightRadius: 28, borderBottomRightRadius: 28, borderWidth: 0, paddingHorizontal: 14 },
  newChat: { height: 52, borderRadius: 26, backgroundColor: c.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 10 }, newChatText: { color: c.onInk, fontSize: 16, fontWeight: '600' },
  link: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12, borderRadius: 16 }, rowLabel: { color: c.onSurface, fontSize: 16, fontWeight: '500', flexShrink: 1 },
  recentLabel: { color: c.secondaryText, fontSize: 13, paddingHorizontal: 12, marginTop: 22, marginBottom: 6 },
  chatRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 16 }, current: { backgroundColor: c.brandTertiary }, chatBody: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 14 }, chatTitle: { color: c.onSurface, fontSize: 15, fontWeight: '400' }, chatMeta: { color: c.secondaryText, fontSize: 12, marginTop: 3 },
  confirmRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingLeft: 12, borderRadius: 16, backgroundColor: c.brandTertiary }, confirmText: { flex: 1, color: c.onSurface, fontSize: 14 }, confirmButton: { minHeight: 44, minWidth: 64, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' }, deleteText: { color: c.error, fontSize: 15, fontWeight: '600' },
  account: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.subtleBorder }, avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.surfaceTertiary, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: c.onSurface, fontSize: 15, fontWeight: '600' },
  search: { backgroundColor: c.brandTertiary, borderRadius: 22, paddingHorizontal: 14, minHeight: 44, marginVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }, searchInput: { flex: 1, color: c.onSurface, fontSize: 16, paddingVertical: 10 },
  hint: { color: c.muted, fontSize: 12, paddingHorizontal: 12, paddingVertical: 14 },
  loading: { marginTop: 40 }, empty: { color: c.secondaryText, fontSize: 14, textAlign: 'center', marginTop: 40, paddingHorizontal: 20, lineHeight: 21 }, error: { color: c.error, fontSize: 13, padding: 12 }, pressed: { opacity: .6 },
}));
