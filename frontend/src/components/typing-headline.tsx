import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Text, useWindowDimensions } from 'react-native';
import { makeStyles } from '@/src/theme';

const phrases = ['your thinking.', 'your questions.', 'your next idea.', 'a fresh start.'];
export function TypingHeadline() {
  const s = useStyles(); const { width } = useWindowDimensions(); const [reduceMotion, setReduceMotion] = useState(true);
  const [index, setIndex] = useState(0); const [count, setCount] = useState(phrases[0].length); const [deleting, setDeleting] = useState(false);
  useEffect(() => { let active = true; AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }); const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion); return () => { active = false; listener.remove(); }; }, []);
  useEffect(() => {
    if (reduceMotion) return;
    const length = phrases[index].length;
    const delay = !deleting && count === length ? 1900 : deleting ? 45 : count === 0 ? 250 : 85;
    const timer = setTimeout(() => {
      if (!deleting && count === length) setDeleting(true);
      else if (deleting && count === 0) { setDeleting(false); setIndex(i => (i + 1) % phrases.length); }
      else setCount(n => n + (deleting ? -1 : 1));
    }, delay);
    return () => clearTimeout(timer);
  }, [index, count, deleting, reduceMotion]);
  return <Text testID="login-title" style={[s.title, { fontSize: width < 360 ? 35 : 40, lineHeight: width < 360 ? 43 : 48 }]} accessibilityLabel="A space for your thinking, your questions, your next idea, a fresh start.">A space for{ '\n' }<Text testID="login-rotating-text" style={s.phrase}>{reduceMotion ? phrases[0] : phrases[index].slice(0, count)}<Text style={s.cursor} accessibilityElementsHidden importantForAccessibility="no">|</Text></Text></Text>;
}
const useStyles = makeStyles(c => ({ title: { color: c.onSurface, fontWeight: '800', letterSpacing: -1.6, minHeight: 102 }, phrase: { color: c.onSurface }, cursor: { color: c.secondaryText, fontWeight: '400' } }));