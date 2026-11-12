import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles, useTheme } from '@/src/theme';
import { Recommended } from '@/src/recommend';
import { useDownloads } from '@/src/local/downloads';
import { useLibrary } from '@/src/local/library';
import { fileSize } from '@/src/local/types';
import { Icon, Notice } from './ui';
import { tap } from '@/src/haptics';

// Download button that turns into a progress bar, then an "installed" state.
export function ModelDownload({ item, primary = false }: { item: Recommended; primary?: boolean }) {
  const s = useStyles(); const { colors } = useTheme(); const { jobs, start, cancel } = useDownloads(); const library = useLibrary();
  const job = jobs[item.id]; const installed = library.models.some(m => m.fileName === item.fileName);
  if (installed) return <View testID={`download-installed-${item.id}`} style={s.installed}><Icon name="checkmark-circle" sf="checkmark.circle.fill" size={18} /><Text style={s.installedText}>Installed · ready offline</Text></View>;
  if (job && !job.error) {
    const fraction = job.total > 0 ? Math.min(1, job.received / job.total) : 0; const percent = Math.round(fraction * 100);
    return <View testID={`download-progress-${item.id}`}>
      <View style={s.progressTop}><Text testID={`download-status-${item.id}`} style={s.status}>{job.received ? `${fileSize(job.received)} of ${fileSize(job.total)} · ${percent}%` : 'Starting download…'}</Text><Pressable testID={`download-cancel-${item.id}`} accessibilityRole="button" accessibilityLabel={`Cancel downloading ${item.name}`} hitSlop={12} style={s.cancel} onPress={() => { tap(); cancel(item.id); }}><Text style={s.cancelText}>Cancel</Text></Pressable></View>
      <View style={s.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}><View style={[s.fill, { width: `${Math.max(2, percent)}%` }]} /></View>
      <Text style={s.hint}>Keep BLKgrid open until it finishes.</Text>
    </View>;
  }
  return <View>
    {!!job?.error && <Notice testID={`download-error-${item.id}`} text={job.error} error />}
    <Pressable testID={`download-${item.id}`} accessibilityRole="button" accessibilityLabel={`Download ${item.name}, ${item.size}`} style={({ pressed }) => [s.button, primary && s.primary, pressed && s.pressed]} onPress={() => { tap(); start(item); }}><Icon name="download-outline" sf="arrow.down.circle" size={18} color={primary ? colors.onInk : colors.onSurface} /><Text style={[s.buttonText, primary && s.primaryText]}>{job?.error ? 'Try again' : 'Download'} · {item.size}</Text></Pressable>
  </View>;
}
const useStyles = makeStyles(c => ({
  button: { height: 48, borderRadius: 24, backgroundColor: c.brandTertiary, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }, buttonText: { color: c.onSurface, fontSize: 15, fontWeight: '600' },
  primary: { height: 56, borderRadius: 28, backgroundColor: c.ink }, primaryText: { color: c.onInk, fontSize: 16 },
  progressTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 }, status: { color: c.onSurface, fontSize: 14, fontWeight: '500' }, cancel: { minHeight: 32, justifyContent: 'center' }, cancelText: { color: c.secondaryText, fontSize: 14, textDecorationLine: 'underline' },
  track: { height: 8, borderRadius: 4, backgroundColor: c.surfaceTertiary, overflow: 'hidden', marginTop: 6 }, fill: { height: 8, borderRadius: 4, backgroundColor: c.ink }, hint: { color: c.secondaryText, fontSize: 12, marginTop: 8 },
  installed: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, installedText: { color: c.onSurface, fontSize: 15, fontWeight: '500' }, pressed: { opacity: .65 },
}));
