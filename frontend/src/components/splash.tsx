import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, SharedValue, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/src/theme';
import { Orb } from './ui';

const SIZE = 112;

// A soft ring that keeps rippling out from the circle while the app loads.
function Ripple({ delay }: { delay: number }) {
  const { colors } = useTheme(); const t = useSharedValue(0);
  useEffect(() => { t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false)); }, [t, delay]);
  const style = useAnimatedStyle(() => ({ opacity: (1 - t.value) * 0.5, transform: [{ scale: 1 + t.value * 1.5 }] }));
  return <Animated.View style={[styles.ring, { borderColor: colors.orbEdge }, style]} />;
}

function Letter({ ch, index, enter }: { ch: string; index: number; enter: SharedValue<number> }) {
  const s = useStyles(); const o = useSharedValue(0);
  useEffect(() => { o.value = withDelay(350 + index * 55, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) })); }, [o, index, enter]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: (1 - o.value) * 10 }] }));
  return <Animated.Text style={[s.name, style]}>{ch}</Animated.Text>;
}

// Opening screen: the BLKgrid circle with a slow ripple, the name and a tagline.
export function Splash({ leaving, onGone }: { leaving: boolean; onGone: () => void }) {
  const s = useStyles(); const { colors } = useTheme();
  const enter = useSharedValue(0); const tag = useSharedValue(0); const screen = useSharedValue(1);
  useEffect(() => { enter.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.back(1.4)) }); tag.value = withDelay(850, withTiming(1, { duration: 500 })); }, [enter, tag]);
  useEffect(() => { if (leaving) screen.value = withTiming(0, { duration: 420 }, done => { if (done) runOnJS(onGone)(); }); }, [leaving, screen, onGone]);
  const orb = useAnimatedStyle(() => ({ opacity: Math.min(1, enter.value * 1.4), transform: [{ scale: 0.6 + enter.value * 0.4 }] }));
  const tagline = useAnimatedStyle(() => ({ opacity: tag.value }));
  const fade = useAnimatedStyle(() => ({ opacity: screen.value, transform: [{ scale: 1 + (1 - screen.value) * 0.04 }] }));
  return <Animated.View testID="splash-screen" pointerEvents={leaving ? 'none' : 'auto'} style={[s.root, fade]}>
    <View style={styles.stage}>
      <Ripple delay={300} /><Ripple delay={1500} />
      <Animated.View style={[styles.glow, { backgroundColor: colors.brandTertiary }, orb]} />
      <Animated.View style={orb}><Orb size={SIZE} /></Animated.View>
    </View>
    <View testID="splash-name" accessible accessibilityLabel="BLKgrid" style={styles.nameRow}>{'BLKgrid'.split('').map((ch, i) => <Letter key={i} ch={ch} index={i} enter={enter} />)}</View>
    <Animated.View style={tagline}><Text style={s.tag}>Private intelligence</Text></Animated.View>
  </Animated.View>;
}
const styles = StyleSheet.create({
  stage: { width: SIZE * 2.6, height: SIZE * 2.6, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 1.5 },
  glow: { position: 'absolute', width: SIZE * 1.5, height: SIZE * 1.5, borderRadius: SIZE },
  nameRow: { flexDirection: 'row', marginTop: 4 },
});
const useStyles = makeStyles(c => ({ root: { ...StyleSheet.absoluteFill, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }, name: { color: c.onSurface, fontSize: 30, fontWeight: '700', letterSpacing: -.6 }, tag: { color: c.secondaryText, fontSize: 14, letterSpacing: 2.2, textTransform: 'uppercase', marginTop: 12 } }));
