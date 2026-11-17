import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { openText, sealText } from '@/src/vault';

// Pictures made with your own OpenAI key are kept only on this device, encrypted.
// Their ids start with "device:"; nothing is uploaded to our storage.
const recent = new Map<string, string>();
const remember = (id: string, base64: string) => { recent.set(id, base64); if (recent.size > 6) recent.delete(recent.keys().next().value as string); };

function browserStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('blkgrid-pictures', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('pictures');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => { const db = open.result; const request = run(db.transaction('pictures', mode).objectStore('pictures')); request.onsuccess = () => { resolve(request.result); db.close(); }; request.onerror = () => { reject(request.error); db.close(); }; };
  });
}
function pictureFile(id: string) {
  const dir = new Directory(Paths.document, 'pictures');
  dir.create({ idempotent: true, intermediates: true });
  return new File(dir, `${id.replace(/[^A-Za-z0-9-]/g, '_')}.enc`);
}

export const isDeviceImage = (id: string) => id.startsWith('device:');

export async function saveDeviceImage(id: string, base64: string) {
  // Shown straight away from memory while the encrypted copy is written.
  remember(id, base64);
  const sealed = await sealText(base64);
  if (Platform.OS === 'web') await browserStore('readwrite', store => store.put(sealed, id));
  else await pictureFile(id).write(sealed);
}

export async function deviceImageBase64(id: string): Promise<string | null> {
  const cached = recent.get(id); if (cached) return cached;
  let sealed: string | undefined;
  if (Platform.OS === 'web') sealed = await browserStore<string | undefined>('readonly', store => store.get(id));
  else { const file = pictureFile(id); sealed = file.exists ? await file.text() : undefined; }
  if (!sealed) return null;
  const base64 = await openText(sealed); remember(id, base64); return base64;
}

export const pictureUri = (base64: string) => `data:image/jpeg;base64,${base64}`;
