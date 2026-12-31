import { useSyncExternalStore } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

// One native picker across chat, model imports, voice imports and chat imports.
let picking = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const notify = () => listeners.forEach(listener => listener());
export function usePickerBusy() { return useSyncExternalStore(subscribe, () => picking, () => false); }
export async function exclusivePicker<T>(open: () => Promise<T>): Promise<T> {
  if (picking) throw new Error('A file or photo picker is already open. Finish or cancel it before choosing another attachment.');
  picking = true; notify();
  try { return await open(); }
  catch (error: any) {
    if (/picking in progress|different document picking/i.test(String(error?.message))) throw new Error('The phone still has a file picker open. Close that picker first. If it is no longer visible, close and reopen BLKgrid once to reset the native picker.');
    throw error;
  } finally { picking = false; notify(); }
}
export function pickDocument(options: DocumentPicker.DocumentPickerOptions) { return exclusivePicker(() => DocumentPicker.getDocumentAsync(options)); }
export function pickPhotos(options: ImagePicker.ImagePickerOptions) { return exclusivePicker(() => ImagePicker.launchImageLibraryAsync(options)); }
