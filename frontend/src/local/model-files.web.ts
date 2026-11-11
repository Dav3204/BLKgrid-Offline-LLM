import type { DocumentPickerAsset } from 'expo-document-picker';
import { LocalModel, validateGGUF } from './types';

async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => { const request = indexedDB.open('private-intelligence-models', 1); request.onupgradeneeded = () => request.result.createObjectStore('files'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(new Error('Local file storage is unavailable in this browser.')); });
}
async function transaction(mode: IDBTransactionMode, run: (store: IDBObjectStore) => void) {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction('files', mode); run(tx.objectStore('files')); tx.oncomplete = () => resolve(); tx.onerror = () => reject(new Error('Not enough browser storage. Import this model on your phone instead.')); tx.onabort = tx.onerror; }); } finally { db.close(); }
}
export async function importModelFile(asset: DocumentPickerAsset, id: string): Promise<LocalModel> {
  const file = asset.file ?? await (await fetch(asset.uri)).blob();
  validateGGUF(asset.name, new Uint8Array(await file.slice(0, 24).arrayBuffer()), file.size);
  await transaction('readwrite', store => { store.put(file, id); });
  return { id, name: asset.name.replace(/\.gguf$/i, ''), fileName: asset.name, uri: `indexeddb:${id}`, size: file.size, importedAt: new Date().toISOString() };
}
export async function deleteModelFile(model: LocalModel) { await transaction('readwrite', store => { store.delete(model.id); }); }
export async function modelFileExists(model: LocalModel) { let found = false; await transaction('readonly', store => { const req = store.getKey(model.id); req.onsuccess = () => { found = req.result !== undefined; }; }); return found; }