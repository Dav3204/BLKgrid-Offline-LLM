import { Platform, TurboModuleRegistry } from 'react-native';
import type { LlamaContext } from 'llama.rn';
import { ChatMessage, LocalModel } from './types';
import { modelFileExists } from './model-files';

export const offlineAvailable = !!TurboModuleRegistry.get('RNLlama');
export const offlineUnavailableReason = 'Offline chat needs the native app with its local engine. Expo Go and browser preview can import and organise files, but cannot run them.';
let context: LlamaContext | null = null;
let loadedId: string | null = null;
let busy = false;
export async function unloadModel() { if (context) { await context.stopCompletion(); await context.release(); } context = null; loadedId = null; }
export async function stopLocalReply() { await context?.stopCompletion(); }

export async function localReply(model: LocalModel, messages: ChatMessage[], system: string, temperature: number, onToken: (text: string) => void, signal?: AbortSignal) {
  if (!offlineAvailable) throw new Error(offlineUnavailableReason);
  if (busy) throw new Error('A local model is already working. Wait for it to finish.');
  busy = true;
  const stop = () => { void stopLocalReply(); };
  signal?.addEventListener('abort', stop);
  try {
    if (!await modelFileExists(model)) throw new Error('The model file is missing. Import it again in Models.');
    if (loadedId !== model.id) {
      await unloadModel();
      const { initLlama } = await import('llama.rn');
      context = await initLlama({ model: model.uri, n_ctx: 2048, n_batch: 128, n_gpu_layers: Platform.OS === 'ios' ? 99 : 0, use_mmap: true });
      loadedId = model.id;
    }
    if (signal?.aborted) throw new Error('Generation stopped.');
    const result = await context!.completion({ messages: [{ role: 'system', content: system || 'You are a helpful, concise assistant running offline on this device.' }, ...messages.filter(m => !m.failed).slice(-12).map(({ role, content }) => ({ role, content }))], n_predict: 512, temperature, stop: ['<|eot_id|>', '<|endoftext|>', '<|im_end|>'] }, data => { if (!signal?.aborted) onToken(data.token); });
    return result.text;
  } finally { signal?.removeEventListener('abort', stop); busy = false; }
}