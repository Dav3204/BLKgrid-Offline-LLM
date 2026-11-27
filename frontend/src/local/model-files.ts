import { Directory, File, FileMode, Paths } from 'expo-file-system';
import type { DocumentPickerAsset } from 'expo-document-picker';
import { LocalModel, validateGGUF, validateListeningModel } from './types';

const clean = (name: string) => name.replace(/\.(gguf|bin)$/i, '');

export async function importModelFile(asset: DocumentPickerAsset, id: string, listening = false): Promise<LocalModel> {
  const source = new File(asset.uri);
  const size = source.size || asset.size || 0;
  if (Paths.availableDiskSpace < size + 100 * 1048576) throw new Error('Not enough storage. Free some space, then import again.');
  const handle = source.open(FileMode.ReadOnly);
  try { (listening ? validateListeningModel : validateGGUF)(asset.name, await handle.readBytes(24), size); } finally { handle.close(); }
  const dir = new Directory(Paths.document, 'models');
  dir.create({ idempotent: true, intermediates: true });
  const destination = new File(dir, `${id}.${listening ? 'bin' : 'gguf'}`);
  try { await source.copy(destination); } catch (error) { if (destination.exists) destination.delete(); throw error; }
  return { id, name: clean(asset.name), fileName: asset.name, uri: destination.uri, size, importedAt: new Date().toISOString() };
}
export async function deleteModelFile(model: LocalModel) { const file = new File(model.uri); if (file.exists) file.delete(); }
export async function modelFileExists(model: LocalModel) { return new File(model.uri).exists; }

export const downloadSupported = true;
// Downloads straight into the app's model folder, reporting progress as it goes.
export async function downloadModelFile(url: string, fileName: string, expectedBytes: number, id: string, onProgress: (received: number, total: number) => void, signal: AbortSignal, listening = false): Promise<LocalModel> {
  if (Paths.availableDiskSpace < expectedBytes + 300 * 1048576) throw new Error('Not enough storage for this model. Free some space, then try again.');
  const dir = new Directory(Paths.document, 'models');
  dir.create({ idempotent: true, intermediates: true });
  const destination = new File(dir, `${id}.${listening ? 'bin' : 'gguf'}`);
  let total = 0;
  const task = File.createDownloadTask(url, destination, { signal, onProgress: ({ bytesWritten, totalBytes }) => { if (totalBytes > 0) total = totalBytes; onProgress(bytesWritten, totalBytes > 0 ? totalBytes : expectedBytes); } });
  try {
    if (!await task.downloadAsync()) throw new Error('The download was incomplete. Please try again.');
    const size = destination.size || 0;
    const handle = destination.open(FileMode.ReadOnly);
    try { (listening ? validateListeningModel : validateGGUF)(fileName, await handle.readBytes(24), size); } finally { handle.close(); }
    if (total > 0 && size !== total) throw new Error('The download was incomplete. Please try again.');
    return { id, name: clean(fileName), fileName, uri: destination.uri, size, importedAt: new Date().toISOString() };
  } catch (error) { if (destination.exists) destination.delete(); throw error; }
}
