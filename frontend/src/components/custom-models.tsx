import React, { useState } from 'react';
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { CustomModel, readCustomModels, writeCustomModels } from '@/src/custom-models';
import { Icon, Notice, SectionLabel } from './ui';
import { Sheet } from './sheet';
import { tap, tapSuccess } from '@/src/haptics';

const empty = { name: '', model: '', baseUrl: '', key: '' };

// "Other models": add any OpenAI-compatible service with its own name and key.
export function CustomModels() {
  const s = useStyles(); const { colors } = useTheme(); const { user } = useAuth(); const qc = useQueryClient(); const userId = user!.user_id;
  const list = useQuery({ queryKey: ['custom-models', userId], queryFn: () => readCustomModels(userId) });
  const [open, setOpen] = useState(false); const [form, setForm] = useState(empty); const [error, setError] = useState('');
  const save = async (next: CustomModel[]) => { await writeCustomModels(userId, next); await qc.invalidateQueries({ queryKey: ['custom-models'] }); await qc.invalidateQueries({ queryKey: ['models'] }); };
  const add = async () => {
    const name = form.name.trim(), model = form.model.trim(), baseUrl = form.baseUrl.trim().replace(/\/+$/, ''), key = form.key.trim();
    if (!name || !model || !key) { setError('Enter a name, the model ID and the API key.'); return; }
    if (!/^https:\/\/[^\s/]+\.[^\s]+$/i.test(baseUrl)) { setError('The address must start with https:// (for example https://api.example.com/v1).'); return; }
    if (/\s/.test(key) || key.length < 8) { setError('That API key doesn’t look right. Paste it without spaces.'); return; }
    try { await save([...(list.data || []), { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: name.slice(0, 40), model, baseUrl, key }]); tapSuccess(); setOpen(false); setForm(empty); setError(''); }
    catch { setError('Could not save this model on your device.'); }
  };
  const remove = (item: CustomModel) => {
    const run = () => { void save((list.data || []).filter(m => m.id !== item.id)); };
    if (Platform.OS === 'web') { if (window.confirm(`Remove “${item.name}”?`)) run(); return; }
    Alert.alert('Remove model?', `“${item.name}” and its key will be deleted from this phone.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: run }]);
  };
  const field = (testID: string, label: string, key: keyof typeof empty, placeholder: string, secret = false) => <View style={s.field}><Text style={s.fieldLabel}>{label}</Text><TextInput testID={testID} style={s.input} value={form[key]} onChangeText={value => setForm(f => ({ ...f, [key]: value }))} placeholder={placeholder} placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} secureTextEntry={secret} /></View>;
  return <View testID="custom-models">
    <SectionLabel testID="custom-models-heading">Other models</SectionLabel>
    <View style={s.group}>
      {(list.data || []).map(item => <View key={item.id} testID={`custom-model-${item.id}`} style={s.row}><View style={s.flex}><Text style={s.name} numberOfLines={1}>{item.name}</Text><Text style={s.meta} numberOfLines={1}>{item.model} · key ····{item.key.slice(-4)}</Text></View><Pressable testID={`custom-model-remove-${item.id}`} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} hitSlop={10} style={s.remove} onPress={() => remove(item)}><Icon name="trash-outline" sf="trash" size={17} color={colors.secondaryText} /></Pressable></View>)}
      <Pressable testID="custom-model-add" accessibilityRole="button" style={({ pressed }) => [s.row, pressed && s.pressed]} onPress={() => { tap(); setError(''); setOpen(true); }}><Icon name="add" sf="plus" size={18} /><Text style={s.name}>Add another model</Text></Pressable>
    </View>
    <Text style={s.help}>Use a model from any service that offers an OpenAI-compatible API. The name, address and key are encrypted and kept only on this phone. That service bills you for usage.</Text>
    <Sheet testID="custom-model-sheet" visible={open} title="Add a model" onClose={() => setOpen(false)}>
      {field('custom-model-name', 'Name', 'name', 'What to call it in BLKgrid')}
      {field('custom-model-id', 'Model ID', 'model', 'Exactly as the service names it')}
      {field('custom-model-url', 'Service address', 'baseUrl', 'https://api.example.com/v1')}
      {field('custom-model-key', 'API key', 'key', 'Paste your key', true)}
      {!!error && <Notice testID="custom-model-error" text={error} error />}
      <Pressable testID="custom-model-save" accessibilityRole="button" style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={add}><Text style={s.buttonText}>Save on this phone</Text></Pressable>
    </Sheet>
  </View>;
}
const useStyles = makeStyles(c => ({
  flex: { flex: 1 }, group: { backgroundColor: c.surfaceSecondary, borderRadius: 22, overflow: 'hidden' },
  row: { minHeight: 58, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: c.subtleBorder },
  name: { color: c.onSurface, fontSize: 16, fontWeight: '500' }, meta: { color: c.secondaryText, fontSize: 12, marginTop: 3 }, remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  help: { color: c.secondaryText, fontSize: 13, lineHeight: 19, marginTop: 10, marginBottom: 8, paddingHorizontal: 4 },
  field: { marginBottom: 12 }, fieldLabel: { color: c.secondaryText, fontSize: 13, marginBottom: 6 }, input: { height: 50, borderRadius: 16, backgroundColor: c.surfaceTertiary, color: c.onSurface, fontSize: 16, paddingHorizontal: 14 },
  button: { height: 54, borderRadius: 27, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, buttonText: { color: c.onInk, fontSize: 16, fontWeight: '600' }, pressed: { opacity: .65 },
}));
