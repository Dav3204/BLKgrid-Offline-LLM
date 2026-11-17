import React, { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import Animated, { Easing, SharedValue, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { makeStyles } from '@/src/theme';
import { Orb } from './ui';

const NAME = 'BLKgrid'.split('');
const FONT = 44; const DOT = 42;
const TOUCH = -(FONT * 0.42 + DOT / 2); // dot centre when it rests on top of the word
// Full version (ms): the name floats in, the dot takes a long fall, bounces once, then it all fades.
const DROP = 750, HIT = 1650, PEAK = 1950, FULL_END = 2150;
// Short version: only the dot drops in, bounces once and fades.
const BALL_HIT = 520, BALL_PEAK = 760, BALL_END = 1000;

function Letter({ ch, enter }: { ch: string; enter: SharedValue<number> }) {
  const s = useStyles();
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, enter.value * 1.5), transform: [{ translateY: (1 - enter.value) * 46 }] }));
  return <Animated.Text style={[s.name, style]}>{ch}</Animated.Text>;
}

// Opening animation, shown every time the app starts.
// mode 'full': the first-time version with the name. mode 'ball': just the dot,
// used once someone has signed in before. null: still finding out which to play.
export function Splash({ mode, ready, onGone }: { mode: 'full' | 'ball' | null; ready: boolean; onGone: () => void }) {
  const s = useStyles();
  const enter = useSharedValue(0); const squash = useSharedValue(0);
  const dotY = useSharedValue(-560); const played = useSharedValue(0); const screen = useSharedValue(1);
  const [finished, setFinished] = React.useState(false);
  useEffect(() => {
    if (!mode) return;
    let cancelled = false;
    const done = () => { if (!cancelled) setFinished(true); };
    AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (cancelled) return;
      if (reduce) { enter.value = withTiming(1, { duration: 250 }); dotY.value = mode === 'full' ? TOUCH : 0; played.value = withDelay(700, withTiming(1, { duration: 1 }, () => runOnJS(done)())); return; }
      if (mode === 'full') {
        // The name floats up into the centre and settles with a soft bounce.
        enter.value = withSpring(1, { damping: 11, stiffness: 90, mass: 0.9 });
        // The dot falls from the top and bounces off the word once.
        dotY.value = withDelay(DROP, withSequence(
          withTiming(TOUCH, { duration: HIT - DROP, easing: Easing.in(Easing.quad) }),
          withTiming(TOUCH - 110, { duration: PEAK - HIT, easing: Easing.out(Easing.quad) }),
        ));
        // The word dips slightly under the impact.
        squash.value = withDelay(HIT, withSequence(withTiming(1, { duration: 70 }), withSpring(0, { damping: 9, stiffness: 220 })));
        played.value = withDelay(FULL_END, withTiming(1, { duration: 1 }, () => runOnJS(done)()));
      } else {
        dotY.value = withSequence(
          withTiming(0, { duration: BALL_HIT, easing: Easing.in(Easing.quad) }),
          withTiming(-70, { duration: BALL_PEAK - BALL_HIT, easing: Easing.out(Easing.quad) }),
        );
        played.value = withDelay(BALL_END, withTiming(1, { duration: 1 }, () => runOnJS(done)()));
      }
    });
    return () => { cancelled = true; };
  }, [mode, enter, dotY, squash, played]);
  // Once the bounce has played and the app is loaded, everything fades together.
  const leaving = finished && ready;
  useEffect(() => { if (leaving) screen.value = withTiming(0, { duration: 320 }, end => { if (end) runOnJS(onGone)(); }); }, [leaving, screen, onGone]);
  const word = useAnimatedStyle(() => ({ transform: [{ translateY: squash.value * 7 }, { scaleY: 1 - squash.value * 0.08 }] }));
  const dot = useAnimatedStyle(() => ({ transform: [{ translateY: dotY.value }] }));
  const fade = useAnimatedStyle(() => ({ opacity: screen.value }));
  return <Animated.View testID="splash-screen" pointerEvents={leaving ? 'none' : 'auto'} style={[s.root, fade]}>
    {mode === 'full' && <Animated.View testID="splash-name" accessible accessibilityLabel="BLKgrid" style={[styles.word, word]}>{NAME.map((ch, i) => <Letter key={i} ch={ch} enter={enter} />)}</Animated.View>}
    {!!mode && <Animated.View testID="splash-dot" style={[styles.dot, dot]}><Orb size={DOT} /></Animated.View>}
  </Animated.View>;
}
const styles = StyleSheet.create({ word: { flexDirection: 'row' }, dot: { position: 'absolute' } });
const useStyles = makeStyles(c => ({ root: { ...StyleSheet.absoluteFill, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, name: { color: c.onSurface, fontSize: FONT, lineHeight: FONT * 1.15, fontWeight: '700', letterSpacing: -1 } }));
