import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/src/theme';
import { CloudModel } from '@/src/models';
import { LocalModel, fileSize } from '@/src/local/types';
import { Engine } from '@/src/state/prefs';
import { Glass, Icon, Orb } from './ui';
import { isFreeOfflineFile } from '@/src/recommend';
import { tap } from '@/src/haptics';

type Props = { label: string; top: number; cloud: CloudModel[]; local: LocalModel[]; selectedId: string; currentEngine: Engine | null; localOnly: boolean; premium: boolean; onUpgrade: () => void; disabled?: boolean; saving?: boolean; onSelect: (id: string, engine: Engine) => void; onAddKey: () => void; onImport: () => void };

// Island-sized pill in the header. Tapping it drops a glass bubble of models.
export function ModelPill({ label, top, cloud, local, selectedId, currentEngine, localOnly, premium, onUpgrade, disabled, saving, onSelect, onAddKey, onImport }: Props) {
  const s = useStyles(); const { colors } = useTheme(); const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState(false); const [mounted, setMounted] = useState(false);
  const pop = useSharedValue(0); const fade = useSharedValue(0);
  useEffect(() => {
    if (open) { setMounted(true); pop.value = withSpring(1, { damping: 13, stiffness: 190, mass: 0.8 }); fade.value = withTiming(1, { duration: 140 }); }
    else { pop.value = withTiming(0, { duration: 160 }); fade.value = withTiming(0, { duration: 160 }, done => { if (done) runOnJS(setMounted)(false); }); }
  }, [open, pop, fade]);
  const bubble = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ translateY: (pop.value - 1) * 26 }, { scaleX: 0.42 + pop.value * 0.58 }, { scaleY: 0.3 + pop.value * 0.7 }] }));
  const dim = useAnimatedStyle(() => ({ opacity: fade.value }));
  const choose = (id: string, engine: Engine) => { tap(); setOpen(false); onSelect(id, engine); };
  // paid=true rows belong to Premium: on the Free plan they open the upgrade screen.
  const row = (id: string, engine: Engine, name: string, detail: string, available: boolean, paid: boolean) => {
    const upsell = paid && !premium; const usable = available && !upsell;
    const selected = id === selectedId && usable; const moves = !!currentEngine && currentEngine !== engine && usable;
    return <Pressable key={id} testID={`chat-select-model-${id}`} accessibilityRole="menuitem" disabled={(!usable && !upsell) || saving} accessibilityState={{ disabled: !usable && !upsell, selected }} style={({ pressed }) => [s.row, selected && s.selected, pressed && s.pressed]} onPress={() => { if (upsell) { tap(); setOpen(false); onUpgrade(); } else choose(id, engine); }}>
      <View style={s.rowBody}><Text testID={`model-name-${id}`} style={[s.name, !usable && s.locked]} numberOfLines={1}>{name}</Text><Text testID={usable ? undefined : `model-unavailable-${id}`} style={s.detail} numberOfLines={1}>{upsell ? 'Premium' : moves ? 'Starts a new chat' : detail}</Text></View>
      {selected ? <Icon name="checkmark" sf="checkmark" size={17} /> : !usable ? <Icon name="lock-closed-outline" sf="lock" size={15} color={colors.muted} /> : null}
    </Pressable>;
  };
  const action = (testID: string, text: string, onPress: () => void) => <Pressable testID={testID} accessibilityRole="button" style={({ pressed }) => [s.action, pressed && s.pressed]} onPress={() => { setOpen(false); onPress(); }}><Icon name="add" sf="plus" size={16} color={colors.secondaryText} /><Text style={s.actionText}>{text}</Text></Pressable>;
  return <>
    <Pressable testID="chat-model-picker-button" accessibilityRole="button" accessibilityLabel={`Model: ${label}. Change model`} disabled={disabled} onPress={() => { tap(); setOpen(true); }} style={({ pressed }) => pressed && s.pressed}>
      <Glass style={s.pill}>{saving ? <ActivityIndicator testID="saving-chat-model" size="small" color={colors.onSurface} /> : <Orb size={10} />}<Text testID="chat-model-name" style={s.pillText} numberOfLines={1}>{label}</Text><Icon name="chevron-down" sf="chevron.down" size={11} color={colors.secondaryText} /></Glass>
    </Pressable>
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={() => setOpen(false)}>
      <Animated.View style={[s.backdrop, dim]}><Pressable testID="chat-model-sheet-backdrop" accessibilityLabel="Close models" style={s.fill} onPress={() => setOpen(false)} /></Animated.View>
      <Animated.View style={[s.bubbleWrap, { top, width: Math.min(width - 32, 340), left: (width - Math.min(width - 32, 340)) / 2 }, bubble]}>
        <Glass solid testID="chat-model-sheet" accessibilityViewIsModal style={s.bubble}>
          <ScrollView style={{ maxHeight: height * 0.62 }} showsVerticalScrollIndicator={false}>
            {!localOnly && <><Text testID="builtin-section-title" style={s.section}>{premium ? 'Built in · Unlimited' : 'Built in · Free'}</Text>
              {cloud.length ? cloud.filter(m => m.builtin).map(m => row(m.id, 'cloud', m.name, m.description, m.available, false)) : <ActivityIndicator testID="models-loading" color={colors.onSurface} style={s.loading} />}
              <Text testID="cloud-section-title" style={s.section}>Your API keys</Text>
              {cloud.filter(m => !m.builtin).map(m => row(m.id, 'cloud', m.name, m.available ? m.description : m.unavailable_reason === 'Image storage unavailable' ? 'Image storage unavailable' : `Add your ${m.vendor} key`, m.available, true))}
              {premium ? action('models-manage-keys', 'Add an API key', onAddKey) : action('models-upgrade', 'Unlock every model with Premium', onUpgrade)}</>}
            <Text testID="local-section-title" style={s.section}>On this device</Text>
            {local.map(m => row(m.id, 'on_device', m.name, `${fileSize(m.size)} · Offline`, true, !isFreeOfflineFile(m.fileName)))}
            {action('picker-import-model', local.length ? 'Add another model' : 'Get an offline model', onImport)}
          </ScrollView>
        </Glass>
      </Animated.View>
    </Modal>
  </>;
}
const useStyles = makeStyles(c => ({
  fill: { flex: 1 }, backdrop: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: c.backdrop },
  pill: { height: 40, minWidth: 128, maxWidth: 230, borderRadius: 20, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, pillText: { color: c.onSurface, fontSize: 14, fontWeight: '600', flexShrink: 1, letterSpacing: -.2 },
  bubbleWrap: { position: 'absolute', transformOrigin: 'top' }, bubble: { borderRadius: 32, padding: 10 },
  section: { color: c.secondaryText, fontSize: 12, paddingHorizontal: 12, marginTop: 10, marginBottom: 4 },
  row: { minHeight: 56, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }, selected: { backgroundColor: c.brandTertiary }, rowBody: { flex: 1 },
  name: { color: c.onSurface, fontSize: 15, fontWeight: '500' }, locked: { color: c.muted }, detail: { color: c.secondaryText, fontSize: 12, marginTop: 3 },
  action: { minHeight: 46, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }, actionText: { color: c.secondaryText, fontSize: 14 },
  loading: { marginVertical: 16 }, pressed: { opacity: .6 },
}));
