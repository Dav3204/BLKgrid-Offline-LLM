import React, { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { makeStyles } from '@/src/theme';
import { Orb } from './ui';

// Opening screen: the BLKgrid circle and name, then a fade into the app.
export function Splash({ leaving, onGone }: { leaving: boolean; onGone: () => void }) {
  const s = useStyles();
  const enter = useSharedValue(0); const label = useSharedValue(0); const screen = useSharedValue(1);
  useEffect(() => { enter.value = withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) }); label.value = withDelay(300, withTiming(1, { duration: 500 })); }, [enter, label]);
  useEffect(() => { if (leaving) screen.value = withTiming(0, { duration: 380 }, done => { if (done) runOnJS(onGone)(); }); }, [leaving, screen, onGone]);
  const orb = useAnimatedStyle(() => ({ opacity: enter.value, transform: [{ scale: 0.7 + enter.value * 0.3 }] }));
  const name = useAnimatedStyle(() => ({ opacity: label.value, transform: [{ translateY: (1 - label.value) * 8 }] }));
  const fade = useAnimatedStyle(() => ({ opacity: screen.value }));
  return <Animated.View testID="splash-screen" pointerEvents={leaving ? 'none' : 'auto'} style={[s.root, fade]}>
    <Animated.View style={orb}><Orb size={104} /></Animated.View>
    <Animated.View style={name}><Text testID="splash-name" style={s.name}>BLKgrid</Text></Animated.View>
  </Animated.View>;
}
const useStyles = makeStyles(c => ({ root: { ...StyleSheet.absoluteFill, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', gap: 28 }, name: { color: c.onSurface, fontSize: 26, fontWeight: '700', letterSpacing: -.8 } }));
