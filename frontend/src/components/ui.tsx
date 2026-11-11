import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, ViewProps, StyleProp, ViewStyle, ColorValue } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Ionicons from '@react-native-vector-icons/ionicons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { makeStyles, useTheme } from '@/src/theme';

type IconProps = { name: React.ComponentProps<typeof Ionicons>['name']; sf: string; size?: number; color?: ColorValue };
export function Icon({ name, sf, size = 22, color }: IconProps) {
  const { colors } = useTheme();
  if (Platform.OS === 'ios') return <SymbolView name={sf as any} tintColor={color || colors.onSurface} weight="regular" style={{ width: size, height: size }} />;
  return <Ionicons name={name} size={size} color={color || colors.onSurface} />;
}

export function Glass({ children, style, ...props }: ViewProps) {
  const s = useStyles();
  const { scheme } = useTheme();
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) return <GlassView glassEffectStyle="regular" style={[s.glass, style]} {...props}>{children}</GlassView>;
  return <View style={[s.glass, s.glassFallback, style]} {...props}>{Platform.OS !== 'web' && <BlurView intensity={65} tint={scheme} style={StyleSheet.absoluteFill} />}{children}</View>;
}

export function IconButton({ testID, onPress, icon, sf, label, disabled, style }: { testID: string; onPress: () => void; icon: IconProps['name']; sf: string; label: string; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress} disabled={disabled} style={({ pressed }) => [s.iconButton, style, (pressed || disabled) && s.pressed]}><Icon name={icon} sf={sf} /></Pressable>;
}

export function SectionLabel({ children, testID }: { children: React.ReactNode; testID: string }) {
  const s = useStyles();
  return <Text testID={testID} style={s.sectionLabel}>{children}</Text>;
}

export function Notice({ text, testID, error = false }: { text: string; testID: string; error?: boolean }) {
  const s = useStyles(); const { colors } = useTheme();
  return <View style={s.notice} testID={testID} accessibilityLiveRegion="polite"><Icon name={error ? 'alert-circle-outline' : 'information-circle-outline'} sf={error ? 'exclamationmark.circle' : 'info.circle'} size={18} color={error ? colors.error : colors.secondaryText} /><Text style={[s.noticeText, error && { color: colors.error }]}>{text}</Text></View>;
}

const useStyles = makeStyles(c => ({
  glass: { overflow: 'hidden', borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, borderColor: c.glassEdge },
  glassFallback: { backgroundColor: c.glass },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: .5, transform: [{ scale: .97 }] },
  sectionLabel: { fontSize: 12, fontWeight: '500', color: c.secondaryText, letterSpacing: 1.1, textTransform: 'uppercase', marginTop: 28, marginBottom: 10, paddingHorizontal: 4 },
  notice: { flexDirection: 'row', gap: 9, paddingVertical: 12, alignItems: 'flex-start' },
  noticeText: { flex: 1, color: c.secondaryText, fontSize: 13, lineHeight: 19 },
}));