import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, ViewProps, StyleProp, ViewStyle, ColorValue } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';
import Ionicons from '@react-native-vector-icons/ionicons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';
import { makeStyles, useTheme } from '@/src/theme';

export type IconProps = { name: React.ComponentProps<typeof Ionicons>['name']; sf: string; size?: number; color?: ColorValue };
export function Icon({ name, sf, size = 22, color }: IconProps) {
  const { colors } = useTheme();
  if (Platform.OS === 'ios') return <SymbolView name={sf as any} tintColor={color || colors.onSurface} weight="medium" style={{ width: size, height: size }} />;
  return <Ionicons name={name} size={size} color={color || colors.onSurface} />;
}

// Liquid glass on supported iOS; blurred or solid translucent surface elsewhere.
// `solid` keeps floating panels readable where real glass isn't available.
export function Glass({ children, style, solid, ...props }: ViewProps & { solid?: boolean }) {
  const s = useStyles();
  const { scheme, colors } = useTheme();
  if (Platform.OS === 'ios' && isLiquidGlassAvailable()) return <GlassView glassEffectStyle="regular" style={[s.glass, style]} {...props}>{children}</GlassView>;
  return <View style={[s.glass, { backgroundColor: solid ? colors.glassSolid : colors.glass }, style]} {...props}>{Platform.OS !== 'web' && <BlurView intensity={70} tint={scheme} style={StyleSheet.absoluteFill} />}{children}</View>;
}

// The BLKgrid circle. Pulses while a model is working.
export function Orb({ size = 22, pulse = false, testID }: { size?: number; pulse?: boolean; testID?: string }) {
  const { colors } = useTheme();
  const beat = useSharedValue(0);
  useEffect(() => {
    if (pulse) beat.value = withRepeat(withTiming(1, { duration: 720, easing: Easing.inOut(Easing.quad) }), -1, true);
    else { cancelAnimation(beat); beat.value = withTiming(0, { duration: 200 }); }
    return () => cancelAnimation(beat);
  }, [pulse, beat]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 0.8 + beat.value * 0.28 }], opacity: 0.75 + beat.value * 0.25 }));
  return <Animated.View testID={testID} accessibilityElementsHidden importantForAccessibility="no" style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.orb, borderWidth: Math.max(1, size / 48), borderColor: colors.orbEdge }, pulse && style]} />;
}

export function IconButton({ testID, onPress, icon, sf, label, disabled, style, size, color }: { testID: string; onPress: () => void; icon: IconProps['name']; sf: string; label: string; disabled?: boolean; style?: StyleProp<ViewStyle>; size?: number; color?: ColorValue }) {
  const s = useStyles();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} testID={testID} onPress={onPress} disabled={disabled} style={({ pressed }) => [s.iconButton, style, (pressed || disabled) && s.pressed]}><Icon name={icon} sf={sf} size={size} color={color} /></Pressable>;
}

// Round floating glass button used in screen headers.
export function GlassButton(props: React.ComponentProps<typeof IconButton>) {
  const s = useStyles();
  return <Glass style={s.glassButton}><IconButton size={20} {...props} /></Glass>;
}

export function ScreenHeader({ title, onBack, top, testID }: { title: string; onBack: () => void; top: number; testID: string }) {
  const s = useStyles();
  return <View style={[s.header, { paddingTop: top + 8 }]}><GlassButton testID={`${testID}-back`} icon="chevron-back" sf="chevron.left" label="Back" onPress={onBack} /><Text testID={`${testID}-title`} style={s.headerTitle} numberOfLines={1}>{title}</Text><View style={s.headerSpace} /></View>;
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
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  glassButton: { width: 44, height: 44, borderRadius: 22 },
  pressed: { opacity: .5, transform: [{ scale: .96 }] },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: c.onSurface, letterSpacing: -.3 },
  headerSpace: { width: 44 },
  sectionLabel: { fontSize: 13, fontWeight: '500', color: c.secondaryText, marginTop: 32, marginBottom: 10, paddingHorizontal: 4 },
  notice: { flexDirection: 'row', gap: 9, paddingVertical: 12, alignItems: 'flex-start' },
  noticeText: { flex: 1, color: c.secondaryText, fontSize: 13, lineHeight: 19 },
}));
