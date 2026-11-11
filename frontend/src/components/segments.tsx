import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import SegmentedControl from '@react-native-segmented-control/segmented-control';
import { makeStyles, useTheme } from '@/src/theme';

// The library's older class declaration references removed React Native types.
const NativeSegments = SegmentedControl as unknown as React.ComponentType<{ testID: string; values: string[]; selectedIndex: number; onChange: (event: { nativeEvent: { selectedSegmentIndex: number } }) => void; appearance: 'light' | 'dark'; style: object }>;

export function Segments({ values, index, onChange, testID }: { values: string[]; index: number; onChange: (n: number) => void; testID: string }) {
  const s = useStyles(); const { scheme } = useTheme();
  if (Platform.OS === 'ios') return <NativeSegments testID={testID} values={values} selectedIndex={index} onChange={e => onChange(e.nativeEvent.selectedSegmentIndex)} appearance={scheme} style={s.native} />;
  return <View style={s.track} testID={testID} accessibilityRole="tablist">{values.map((value, n) => <Pressable testID={`${testID}-${n}`} accessibilityRole="tab" accessibilityState={{ selected: n === index }} {...(Platform.OS === 'web' ? { 'aria-selected': n === index } : {})} key={value} style={[s.item, n === index && s.selected]} onPress={() => onChange(n)}><Text style={[s.label, n === index && s.selectedLabel]}>{value}</Text></Pressable>)}</View>;
}
const useStyles = makeStyles(c => ({ native: { height: 44 }, track: { flexDirection: 'row', backgroundColor: c.surfaceTertiary, borderRadius: 12, padding: 3 }, item: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9 }, selected: { backgroundColor: c.grouped, shadowColor: c.shadow, shadowOpacity: .07, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }, label: { color: c.secondaryText, fontSize: 13, fontWeight: '500' }, selectedLabel: { color: c.onSurface, fontWeight: '600' } }));