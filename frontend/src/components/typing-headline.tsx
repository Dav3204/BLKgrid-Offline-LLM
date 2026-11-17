import React, { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/src/theme';
import { Orb } from './ui';

const phrases = ['your thinking.', 'your questions.', 'your next idea.', 'a fresh start.'];
const COLS = 4, ROWS = 5;

// One square of a dissolving letter: flashes in, drifts and fades.
function Pixel({ index, size, color }: { index: number; size: number; color: string }) {
  const seed = useMemo(() => ({ delay: Math.random() * 170, life: 170 + Math.random() * 230, dx: 0, dy: -Math.random() * size, peak: 0.45 + Math.random() * 0.55 }), [size]);
  const t = useSharedValue(0); const o = useSharedValue(0);
  useEffect(() => {
    o.value = withSequence(withTiming(seed.peak, { duration: 1 }), withDelay(seed.delay, withTiming(0, { duration: seed.life })));
    t.value = withDelay(seed.delay, withTiming(1, { duration: seed.life + 40 }));
  }, [o, t, seed]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateX: t.value * seed.dx }, { translateY: t.value * seed.dy }] }));
  return <Animated.View style={[{ position: 'absolute', width: size, height: size, backgroundColor: color, left: `${((index % COLS) + 0.25) * (100 / COLS)}%`, top: `${28 + Math.floor(index / COLS) * (56 / ROWS)}%` }, style]} />;
}

function Char({ ch, gone, textStyle, fontSize, color }: { ch: string; gone: boolean; textStyle: object; fontSize: number; color: string }) {
  const o = useSharedValue(0);
  // A deleted letter vanishes at once; only its pixels linger.
  useEffect(() => { if (gone) { cancelAnimation(o); o.value = 0; } else o.value = withTiming(1, { duration: 90 }); }, [gone, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <View>
    <Animated.Text style={[textStyle, style]}>{ch === ' ' ? '\u00A0' : ch}</Animated.Text>
    {gone && ch !== ' ' && <View style={StyleSheet.absoluteFill} pointerEvents="none">{Array.from({ length: COLS * ROWS }, (_, i) => <Pixel key={i} index={i} size={Math.max(2, Math.round(fontSize * 0.075))} color={color} />)}</View>}
  </View>;
}

// Types each phrase, then deletes it letter by letter as a pixel dissolve.
export function TypingHeadline() {
  const s = useStyles(); const { colors } = useTheme(); const { width } = useWindowDimensions(); const [reduceMotion, setReduceMotion] = useState(true);
  const [state, setState] = useState({ index: 0, typed: phrases[0].length, keep: phrases[0].length, deleting: false });
  useEffect(() => { let active = true; AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }); const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion); return () => { active = false; listener.remove(); }; }, []);
  useEffect(() => {
    if (reduceMotion) return;
    const { index, typed, keep, deleting } = state; const length = phrases[index].length;
    const delay = !deleting && typed === length ? 2000 : deleting ? (keep === 0 ? 520 : 55) : typed === 0 ? 200 : 80;
    const timer = setTimeout(() => {
      if (!deleting && typed === length) setState({ ...state, deleting: true, keep: keep - 1 });
      else if (deleting && keep === 0) setState({ index: (index + 1) % phrases.length, typed: 0, keep: 0, deleting: false });
      else if (deleting) setState({ ...state, keep: keep - 1 });
      else setState({ ...state, typed: typed + 1, keep: typed + 1 });
    }, delay);
    return () => clearTimeout(timer);
  }, [state, reduceMotion]);
  const fontSize = width < 360 ? 31 : 40; const lineHeight = Math.round(fontSize * 1.2);
  const size = { fontSize, lineHeight };
  const phrase = reduceMotion ? phrases[0] : phrases[state.index];
  const typed = reduceMotion ? phrase.length : state.typed; const keep = reduceMotion ? phrase.length : state.keep;
  // The cursor is the BLKgrid dot, sitting on the baseline like a full stop; it sweeps back over the words as they dissolve.
  const cursor = <View key="cursor" testID="login-cursor" style={[s.cursor, { height: lineHeight, paddingBottom: Math.round((lineHeight - fontSize) / 2 + fontSize * 0.2) }]}><Orb size={Math.round(fontSize * 0.3)} /></View>;
  return <View testID="login-title" accessible accessibilityRole="header" accessibilityLabel="A space for your thinking, your questions, your next idea, a fresh start." style={{ minHeight: lineHeight * 3 }}>
    <Text style={[s.title, size]}>A space for</Text>
    <View testID="login-rotating-text" style={s.line}>
      {phrase.slice(0, typed).split('').flatMap((ch, i) => [i === keep ? cursor : null, <Char key={`${state.index}-${i}`} ch={ch} gone={i >= keep} textStyle={[s.title, size]} fontSize={fontSize} color={colors.onSurface} />])}
      {keep >= typed && cursor}
    </View>
  </View>;
}
const useStyles = makeStyles(c => ({ title: { color: c.onSurface, fontWeight: '800', letterSpacing: -1.4 }, line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }, cursor: { justifyContent: 'flex-end', marginLeft: 5 } }));
