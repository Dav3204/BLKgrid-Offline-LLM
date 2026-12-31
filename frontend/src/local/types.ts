export type LocalModel = { id: string; name: string; fileName: string; size: number; uri: string; importedAt: string };
export type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; image_id?: string | null; citations?: string[]; failed?: boolean; web_context_used?: boolean };
export type LocalConversation = { id: string; title: string; model_id: string; engine: 'on_device'; updated_at: string; last_preview: string; messages: ChatMessage[] };
export function fileSize(bytes: number) { return bytes >= 1073741824 ? `${(bytes / 1073741824).toFixed(1)} GB` : `${Math.max(.1, bytes / 1048576).toFixed(1)} MB`; }
export function validateGGUF(name: string, header: Uint8Array, size: number) {
  if (!name.toLowerCase().endsWith('.gguf')) throw new Error('Choose a .gguf model file. ZIP, safetensors and executable files are not supported.');
  if (size < 24 || String.fromCharCode(...header.slice(0, 4)) !== 'GGUF') throw new Error('This is not a valid GGUF file. Download the complete model, not its web page.');
  if (header.length >= 8 && ![2, 3].includes(new DataView(header.buffer, header.byteOffset).getUint32(4, true))) throw new Error('This GGUF version is not supported. Use a GGUF v2 or v3 model.');
}// Listening models use the older GGML container, saved as a .bin file.
export function validateListeningModel(name: string, header: Uint8Array, size: number) {
  if (!name.toLowerCase().endsWith('.bin')) throw new Error('Choose a listening model file ending in .bin.');
  if (size < 1048576 || String.fromCharCode(...header.slice(0, 4)) !== 'lmgg') throw new Error('This is not a valid listening model. Download the complete file, not its web page.');
}
