import { Directory, File, FileMode, Paths } from 'expo-file-system';
import type { DocumentPickerAsset } from 'expo-document-picker';
import { LocalModel, validateGGUF } from './types';

export async function importModelFile(asset: DocumentPickerAsset, id: string): Promise<LocalModel> {
  const source = new File(asset.uri);
  const size = source.size || asset.size || 0;
  if (Paths.availableDiskSpace < size + 100 * 1048576) throw new Error('Not enough storage. Free some space, then import again.');
  const handle = source.open(FileMode.ReadOnly);
  try { validateGGUF(asset.name, await handle.readBytes(24), size); } finally { handle.close(); }
  const dir = new Directory(Paths.document, 'models');
  dir.create({ idempotent: true, intermediates: true });
  const destination = new File(dir, `${id}.gguf`);
  try { await source.copy(destination); } catch (error) { if (destination.exists) destination.delete(); throw error; }
  return { id, name: asset.name.replace(/\.gguf$/i, ''), fileName: asset.name, uri: destination.uri, size, importedAt: new Date().toISOString() };
}
export async function deleteModelFile(model: LocalModel) { const file = new File(model.uri); if (file.exists) file.delete(); }
export async function modelFileExists(model: LocalModel) { return new File(model.uri).exists; }