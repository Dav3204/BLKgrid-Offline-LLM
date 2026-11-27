import { ChatMessage, LocalModel } from './types';
import { Tuning } from './tuning';
export const offlineAvailable = false;
export const offlineUnavailableReason = 'Offline chat needs the native app with its local engine. Expo Go and browser preview can import and organise files, but cannot run them.';
export async function unloadModel() {}
export async function stopLocalReply() {}
export async function localReply(_model: LocalModel, _messages: ChatMessage[], _system: string, _temperature: number, _tuning: Tuning, _keepLoaded: boolean, _onToken: (text: string) => void, _signal?: AbortSignal): Promise<string> { throw new Error(offlineUnavailableReason); }
export async function localListen(_model: LocalModel, _audioFile: LocalModel, _wavUri: string, _tuning: Tuning): Promise<string> { throw new Error(offlineUnavailableReason); }
