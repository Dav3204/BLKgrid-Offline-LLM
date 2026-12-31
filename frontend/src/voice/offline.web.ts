import { LocalModel } from '@/src/local/types';

// Offline voice runs only in the phone app; a browser can store the files but not use them.
export const canHearWithModel = false;
export const canHearWithListeningModel = false;
export const canSpeakOffline = false;
const reason = 'Offline voice needs the phone app.';
export async function releaseOfflineVoice() {}
export async function listenOffline(_model: LocalModel, _wavUri: string, _signal: AbortSignal): Promise<string> { throw new Error(reason); }
export async function speakOffline(_text: string, _voice: LocalModel, _vocoder: LocalModel, _signal: AbortSignal, _speed = 1.15): Promise<void> { throw new Error(reason); }
