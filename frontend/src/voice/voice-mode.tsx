import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AudioQuality, IOSOutputFormat, RecordingPresets, getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { makeStyles, useTheme } from '@/src/theme';
import { Icon, IconButton, Orb } from '@/src/components/ui';
import { tap } from '@/src/haptics';

type Phase = 'checking' | 'permission' | 'blocked' | 'idle' | 'listening' | 'thinking' | 'speaking';
// How this conversation hears and speaks: with the user's OpenAI key, or with models on the phone.
export type VoiceEngines = { hear: (uri: string, signal: AbortSignal) => Promise<string>; speak: ((text: string, signal: AbortSignal) => Promise<void>) | null; hearsOnline: boolean };
type Props = { engines: VoiceEngines | null; handsFree: boolean; pauseMs?: number; modelName: string; onSay: (text: string) => Promise<string | null>; onStopReply: () => void; onClose: () => void };
// iPhone records plain 16 kHz sound, the form on-device listening models need. Other platforms keep their usual format.
const RECORDING = Platform.OS !== 'ios' ? RecordingPresets.HIGH_QUALITY : { ...RecordingPresets.HIGH_QUALITY, extension: '.wav', sampleRate: 16000, numberOfChannels: 1, bitRate: 256000, ios: { extension: '.wav', outputFormat: IOSOutputFormat.LINEARPCM, audioQuality: AudioQuality.HIGH, sampleRate: 16000, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false } };

const SPEECH_LEVEL = -38; // dB; louder than this counts as talking
const WAIT_MS = 15000; const MAX_MS = 60000;
const status: Record<Phase, string> = { checking: '', permission: 'Talk with your voice', blocked: 'Microphone is off', idle: 'Tap to talk', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking' };

// Full-screen conversation: you talk, the chat's model answers, and the answer is spoken back.
export function VoiceMode(props: Props) {
  return <Modal visible={!!props.engines} animationType="fade" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={props.onClose}>{props.engines && <VoiceSession {...props} engines={props.engines} />}</Modal>;
}

function VoiceSession({ engines, handsFree, pauseMs = 550, modelName, onSay, onStopReply, onClose }: Props & { engines: VoiceEngines }) {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets();
  const recorder = useAudioRecorder({ ...RECORDING, isMeteringEnabled: true });
  const level = useAudioRecorderState(recorder, 100);
  const [phase, setPhaseState] = useState<Phase>('checking'); const phaseRef = useRef<Phase>('checking');
  const [heard, setHeard] = useState(''); const [reply, setReply] = useState(''); const [note, setNote] = useState('');
  const turn = useRef<AbortController | null>(null); const talked = useRef(false); const quietSince = useRef(0); const began = useRef(0); const starting = useRef(false); const mounted = useRef(true);
  const setPhase = (next: Phase) => { phaseRef.current = next; setPhaseState(next); };

  const listen = async () => {
    if (starting.current || !mounted.current) return; starting.current = true; setNote(''); setPhase('checking');
    try {
      const permission = await getRecordingPermissionsAsync();
      if (!mounted.current) return;
      if (!permission.granted) { setPhase(permission.canAskAgain ? 'permission' : 'blocked'); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync(); if (!mounted.current) return; recorder.record();
      talked.current = false; quietSince.current = 0; began.current = Date.now(); setPhase('listening'); tap();
    } catch { if (mounted.current) { setPhase('idle'); setNote('The microphone could not be started. Check microphone access in Settings → Voice.'); } }
    finally { starting.current = false; }
  };
  // Nothing was said: stop recording and wait for a tap.
  const rest = async (message: string) => { if (phaseRef.current !== 'listening') return; setPhase('idle'); setNote(message); try { await recorder.stop(); } catch {} };
  // Stop recording, turn it into text, ask the model, then speak the answer.
  const finish = async () => {
    if (phaseRef.current !== 'listening') return;
    setPhase('thinking'); const current = new AbortController(); turn.current = current;
    try {
      await recorder.stop(); const uri = recorder.uri;
      if (!uri) throw new Error('Nothing was recorded. Tap to try again.');
      const text = await engines.hear(uri, current.signal); if (current.signal.aborted) return;
      if (!text) { setPhase('idle'); setNote('I didn’t catch that. Tap to try again.'); return; }
      setHeard(text); setReply('');
      const answer = await onSay(text); if (current.signal.aborted) return;
      if (!answer) { setPhase('idle'); setNote('No reply came back. Close voice to see what went wrong.'); return; }
      setReply(answer);
      // With nothing to speak with, the answer stays on screen to read.
      if (!engines.speak) { setPhase('idle'); return; }
      setPhase('speaking');
      await engines.speak(answer, current.signal); if (current.signal.aborted) return;
      if (handsFree) await listen(); else setPhase('idle');
    } catch (e: any) { if (!current.signal.aborted) { setPhase('idle'); setNote(e?.message || 'Something went wrong. Tap to try again.'); } }
  };
  const actions = useRef({ listen, finish, rest });
  useEffect(() => { actions.current = { listen, finish, rest }; });

  // Ask for the microphone only after explaining why; start listening straight away when it is already allowed.
  useEffect(() => {
    let alive = true; mounted.current = true;
    getRecordingPermissionsAsync().then(permission => { if (!alive) return; if (permission.granted) void actions.current.listen(); else setPhase(permission.canAskAgain ? 'permission' : 'blocked'); }).catch(() => { if (alive) setPhase('permission'); });
    const sub = AppState.addEventListener('change', state => { if (state === 'active' && (phaseRef.current === 'blocked' || phaseRef.current === 'permission')) getRecordingPermissionsAsync().then(permission => { if (!alive) return; setPhase(permission.granted ? 'idle' : permission.canAskAgain ? 'permission' : 'blocked'); }).catch(() => {}); });
    return () => { alive = false; mounted.current = false; sub.remove(); turn.current?.abort(); try { if (recorder.isRecording) recorder.stop().catch(() => {}); } catch {} setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); };
  }, [recorder]);
  // Hands-free: send after a pause in speech. Works from the microphone level, where the device reports one.
  useEffect(() => {
    if (phase !== 'listening' || !level.isRecording) return;
    const time = Date.now();
    if (time - began.current > MAX_MS) { void actions.current.finish(); return; }
    if (!handsFree || level.metering === undefined) return;
    if (level.metering > SPEECH_LEVEL) { talked.current = true; quietSince.current = 0; }
    else if (talked.current) { if (!quietSince.current) quietSince.current = time; else if (time - quietSince.current > pauseMs) void actions.current.finish(); }
    else if (time - began.current > WAIT_MS) void actions.current.rest('Tap when you want to talk.');
  }, [level.metering, level.durationMillis, level.isRecording, phase, handsFree, pauseMs]);

  const allow = async () => {
    if (starting.current) return; starting.current = true; setPhase('checking');
    const permission = await requestRecordingPermissionsAsync().catch(() => null);
    starting.current = false; if (!mounted.current) return;
    if (permission?.granted) await listen();
    // Only send people to Settings once iOS has really recorded a "no" for this app.
    else if (!permission) { setPhase('permission'); setNote('The microphone prompt could not open. Check microphone access in Settings → Voice; older installed builds need the updated microphone configuration.'); }
    else if (!permission.canAskAgain) setPhase('blocked');
    else { setPhase('permission'); setNote('The microphone wasn’t allowed, so voice can’t hear you yet.'); }
  };
  const press = () => {
    if (phase === 'listening') void finish();
    else if (phase === 'thinking' || phase === 'speaking') { turn.current?.abort(); turn.current = null; onStopReply(); void listen(); }
    else if (phase === 'idle') void listen();
  };
  const active = phase === 'listening' || phase === 'speaking';
  const hint = phase === 'listening' ? (handsFree && level.metering !== undefined ? 'Pause when you’re done, or tap to send' : 'Tap to send') : phase === 'speaking' ? 'Tap to interrupt' : phase === 'thinking' ? 'Tap to cancel' : '';
  return <View testID="voice-screen" style={[s.root, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
    <View style={s.header}><Text testID="voice-model" style={s.model} numberOfLines={1}>{modelName}</Text><IconButton testID="voice-close" icon="close" sf="xmark" label="Close voice" onPress={onClose} /></View>
    <View style={s.center}>
      <Orb testID="voice-orb" size={132} pulse={active} />
      <Text testID="voice-status" accessibilityLiveRegion="polite" style={s.status}>{status[phase]}</Text>
      {phase === 'permission' && <Text testID="voice-permission-text" style={s.body}>{engines.hearsOnline ? 'BLKgrid needs the microphone to hear you. Your voice is sent to OpenAI with your own key to be turned into text. Recordings aren’t saved.' : 'BLKgrid needs the microphone to hear you. Your voice is turned into text on this phone and isn’t sent anywhere. Recordings aren’t saved.'}</Text>}
      {phase === 'blocked' && <Text testID="voice-blocked-text" style={s.body}>{Platform.OS === 'web' ? 'Allow the microphone for this site in your browser, then open voice again.' : 'The microphone is turned off for BLKgrid in your phone’s settings. Turn it on to talk, or close this and keep typing.'}</Text>}
      {!!note && <Text testID="voice-note" style={s.note}>{note}</Text>}
      {!!heard && phase !== 'permission' && phase !== 'blocked' && <Text testID="voice-heard" style={s.heard} numberOfLines={3}>{heard}</Text>}
      {!!reply && <Text testID="voice-reply" style={s.reply} numberOfLines={5}>{reply}</Text>}
    </View>
    <View style={s.footer}>
      {phase === 'permission' ? <Pressable testID="voice-allow" accessibilityRole="button" style={({ pressed }) => [s.wide, pressed && s.pressed]} onPress={() => { void allow(); }}><Text style={s.wideText}>Allow microphone</Text></Pressable>
        : phase === 'blocked' ? (Platform.OS !== 'web' && <Pressable testID="voice-open-settings" accessibilityRole="button" style={({ pressed }) => [s.wide, pressed && s.pressed]} onPress={() => { Linking.openSettings().catch(() => {}); }}><Text style={s.wideText}>Open Settings</Text></Pressable>)
        : phase !== 'checking' && <Pressable testID="voice-main" accessibilityRole="button" accessibilityLabel={phase === 'listening' ? 'Send what I said' : phase === 'idle' ? 'Start talking' : 'Stop and talk'} style={({ pressed }) => [s.main, pressed && s.pressed]} onPress={press}><Icon name={phase === 'listening' ? 'arrow-up' : phase === 'idle' ? 'mic' : 'stop'} sf={phase === 'listening' ? 'arrow.up' : phase === 'idle' ? 'mic.fill' : 'stop.fill'} size={26} color={colors.onInk} /></Pressable>}
      <Text testID="voice-hint" style={s.hint}>{hint}</Text>
    </View>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44 }, model: { flex: 1, color: c.secondaryText, fontSize: 14, fontWeight: '500', paddingLeft: 44, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  status: { color: c.onSurface, fontSize: 24, fontWeight: '600', letterSpacing: -.5, marginTop: 36, minHeight: 30 },
  body: { color: c.secondaryText, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 14, maxWidth: 340 },
  note: { color: c.warning, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 12, maxWidth: 340 },
  heard: { color: c.secondaryText, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 24, maxWidth: 340 },
  reply: { color: c.onSurface, fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 12, maxWidth: 340, fontWeight: '400' },
  footer: { alignItems: 'center', minHeight: 116 },
  main: { width: 76, height: 76, borderRadius: 38, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  wide: { height: 54, alignSelf: 'stretch', borderRadius: 27, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }, wideText: { color: c.onInk, fontSize: 16, fontWeight: '600' },
  hint: { color: c.muted, fontSize: 13, marginTop: 14, minHeight: 18, textAlign: 'center' }, pressed: { opacity: .6 },
}));
