import { Platform } from 'react-native';
import { fetch as expoFetch } from 'expo/fetch';
import { File, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { uploadForm } from '@/src/utils/upload';
import { API_URL } from '@/src/config';

// Voice runs on the user's own OpenAI key, sent with each request and never stored.
export type VoiceAccess = { token: string; key: string; premium: boolean };
export const VOICES = ['alloy', 'ash', 'coral', 'sage'] as const;
export type Voice = typeof VOICES[number];

const web = Platform.OS === 'web';
const headers = (access: VoiceAccess) => ({ Authorization: `Bearer ${access.token}`, 'X-Provider-Key': access.key });
async function failure(res: { json: () => Promise<any> }, fallback: string) {
  const data = await res.json().catch(() => ({}));
  return new Error(typeof data.detail === 'string' ? data.detail : fallback);
}

// Turns a recording into text.
export async function transcribe(uri: string, access: VoiceAccess, signal?: AbortSignal) {
  const res = await uploadForm(`${API_URL}/api/voice/transcribe`, { fields: { premium: String(access.premium) }, files: { file: web ? { uri, name: 'speech.webm' } : /\.wav$/i.test(uri) ? { uri, name: 'speech.wav', mimeType: 'audio/wav' } : { uri, name: 'speech.m4a', mimeType: 'audio/mp4' } }, headers: headers(access), signal });
  if (!res.ok) throw await failure(res, 'The recording could not be understood. Try again.');
  return String((await res.json()).text || '').trim();
}

// Speaks the text aloud. Resolves when it has finished playing or was stopped.
export async function speak(text: string, voice: Voice, access: VoiceAccess, signal: AbortSignal) {
  const input = text.replace(/```[\s\S]*?```/g, ' ').replace(/[*_#`>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 4000);
  if (!input) return;
  const res = await expoFetch(`${API_URL}/api/voice/speech`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers(access) }, body: JSON.stringify({ text: input, voice, premium: access.premium }), signal });
  if (!res.ok) throw await failure(res, 'This could not be read aloud. Try again.');
  let uri: string; let discard: () => void;
  if (web) { uri = URL.createObjectURL(await res.blob()); discard = () => URL.revokeObjectURL(uri); }
  else {
    const file = new File(Paths.cache, `speech-${Date.now()}.mp3`);
    await file.write(new Uint8Array(await res.arrayBuffer()));
    uri = file.uri; discard = () => { try { if (file.exists) file.delete(); } catch {} };
  }
  await playAudio(uri, signal, discard);
}

// Plays a sound file, then discards it. Resolves when it has finished or was stopped.
export async function playAudio(uri: string, signal: AbortSignal, discard: () => void) {
  if (signal.aborted) { discard(); return; }
  // Leaving recording mode sends the sound to the loudspeaker instead of the earpiece.
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
  const player = createAudioPlayer({ uri });
  try {
    await new Promise<void>(resolve => {
      player.addListener('playbackStatusUpdate', status => { if (status.didJustFinish) resolve(); });
      signal.addEventListener('abort', () => resolve(), { once: true });
      player.play();
    });
  } finally { try { player.pause(); player.remove(); } catch {} discard(); }
}
