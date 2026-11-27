import type { DocumentPickerAsset } from 'expo-document-picker';
import { LocalModel, validateGGUF, validateListeningModel } from './types';

const clean = (name: string) => name.replace(/\.(gguf|bin)$/i, '');

async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => { const request = indexedDB.open('private-intelligence-models', 1); request.onupgradeneeded = () => request.result.createObjectStore('files'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(new Error('Local file storage is unavailable in this browser.')); });
}
async function transaction(mode: IDBTransactionMode, run: (store: IDBObjectStore) => void) {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction('files', mode); run(tx.objectStore('files')); tx.oncomplete = () => resolve(); tx.onerror = () => reject(new Error('Not enough browser storage. Import this model on your phone instead.')); tx.onabort = tx.onerror; }); } finally { db.close(); }
}
export async function importModelFile(asset: DocumentPickerAsset, id: string, listening = false): Promise<LocalModel> {
  const file = asset.file ?? await (await fetch(asset.uri)).blob();
  (listening ? validateListeningModel : validateGGUF)(asset.name, new Uint8Array(await file.slice(0, 24).arrayBuffer()), file.size);
  await transaction('readwrite', store => { store.put(file, id); });
  return { id, name: clean(asset.name), fileName: asset.name, uri: `indexeddb:${id}`, size: file.size, importedAt: new Date().toISOString() };
}
export async function deleteModelFile(model: LocalModel) { await transaction('readwrite', store => { store.delete(model.id); }); }
export async function modelFileExists(model: LocalModel) { let found = false; await transaction('readonly', store => { const req = store.getKey(model.id); req.onsuccess = () => { found = req.result !== undefined; }; }); return found; }

export const downloadSupported = true;
// Browser version: streams the file into browser storage. Chunks are folded
// into Blobs as they arrive so a large model is not held in script memory.
export async function downloadModelFile(url: string, fileName: string, expectedBytes: number, id: string, onProgress: (received: number, total: number) => void, signal: AbortSignal, listening = false): Promise<LocalModel> {
  const res = await fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error('The download was incomplete. Please try again.');
  const declared = Number(res.headers.get('content-length')) || 0; const total = declared || expectedBytes;
  const reader = res.body.getReader(); const parts: Blob[] = []; let chunks: Uint8Array[] = []; let pending = 0; let received = 0;
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    chunks.push(value); pending += value.length; received += value.length; onProgress(received, total);
    if (pending > 32 * 1048576) { parts.push(new Blob(chunks as BlobPart[])); chunks = []; pending = 0; }
  }
  const file = new Blob([...parts, ...(chunks as BlobPart[])]);
  (listening ? validateListeningModel : validateGGUF)(fileName, new Uint8Array(await file.slice(0, 24).arrayBuffer()), file.size);
  if (declared && file.size !== declared) throw new Error('The download was incomplete. Please try again.');
  await transaction('readwrite', store => { store.put(file, id); });
  return { id, name: clean(fileName), fileName, uri: `indexeddb:${id}`, size: file.size, importedAt: new Date().toISOString() };
}
