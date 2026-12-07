import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File, FileMode } from 'expo-file-system';

// Things added to a message with the + button.
// Pictures are shown to the model for one reply and are not stored.
// Text files are pasted into the message so any model, including offline ones, can read them.
export type Attachment = { id: string; kind: 'image'; name: string; uri: string; base64: string } | { id: string; kind: 'file'; name: string; text: string };

export const MAX_IMAGES = 2;
// Files up to 10 GB can be chosen. A model can only read so much at once, so the first part is what is sent.
const MAX_FILE_BYTES = 10 * 1024 * 1024 * 1024; const READ_BYTES = 200 * 1024;
const ARCHIVE = /\.(zip|zipx|rar|7z|tar|gz|tgz|bz2|xz)$/i; const MAX_IMAGE_BASE64 = 3_500_000;
const TEXT_FILE = /\.(txt|md|markdown|csv|tsv|json|xml|yaml|yml|html?|css|js|jsx|ts|tsx|py|java|kt|swift|c|h|cpp|cs|go|rs|rb|php|sql|sh|log|ini|toml|env)$/i;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export async function pickImage(): Promise<Attachment | null> {
  // The system photo picker shares only the chosen picture, so no photo-library permission is needed.
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true, allowsMultipleSelection: false, exif: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset.base64) throw new Error('This picture could not be read. Try another one.');
  if (asset.base64.length > MAX_IMAGE_BASE64) throw new Error('This picture is too large. Try a smaller one or a screenshot.');
  return { id: newId(), kind: 'image', name: asset.fileName || 'Picture', uri: asset.uri, base64: asset.base64 };
}

export async function pickTextFile(): Promise<Attachment | null> {
  // Large files are read in place rather than copied into the app first.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (ARCHIVE.test(asset.name) || /zip|compressed|x-tar|x-rar/i.test(asset.mimeType || '')) throw new Error('ZIP and other compressed files can’t be attached. Unzip it and attach the file you need.');
  if (!TEXT_FILE.test(asset.name) && !(asset.mimeType || '').startsWith('text/')) throw new Error('Only text files can be attached for now, such as .txt, .md, .csv, .json or code files. PDFs and Word documents aren’t supported yet.');
  let size = asset.size || 0; let bytes: Uint8Array;
  if (Platform.OS === 'web') {
    const blob = asset.file ?? await (await fetch(asset.uri)).blob(); size = blob.size;
    if (size > MAX_FILE_BYTES) throw new Error('This file is larger than 10 GB. Attach a smaller file.');
    bytes = new Uint8Array(await blob.slice(0, READ_BYTES).arrayBuffer());
  } else {
    const file = new File(asset.uri); size = file.size || size;
    if (size > MAX_FILE_BYTES) throw new Error('This file is larger than 10 GB. Attach a smaller file.');
    const handle = file.open(FileMode.ReadOnly);
    try { bytes = await handle.readBytes(Math.min(size, READ_BYTES)); } finally { handle.close(); }
  }
  let text = new TextDecoder().decode(bytes);
  if (!text.trim()) throw new Error('This file is empty.');
  // Say so in the message itself, so the model and the reader both know the file was cut.
  if (size > READ_BYTES) text = `${text}\n[Only the first 200 KB of this file is included. The file is ${size >= 1073741824 ? `${(size / 1073741824).toFixed(1)} GB` : `${(size / 1048576).toFixed(1)} MB`} in total.]`;
  return { id: newId(), kind: 'file', name: asset.name, text };
}

// The message text as it is saved: what was typed, then each file's contents, then a note per picture.
export function composeMessage(typed: string, attachments: Attachment[]) {
  const files = attachments.filter(a => a.kind === 'file').map(a => `File: ${a.name}\n\`\`\`\n${a.kind === 'file' ? a.text : ''}\n\`\`\``);
  const pictures = attachments.filter(a => a.kind === 'image').map(a => `[Picture attached: ${a.name}]`);
  const text = [typed.trim() || (pictures.length && !files.length ? 'What is in this picture?' : files.length ? 'Please read this file.' : ''), ...files, ...pictures].filter(Boolean).join('\n\n');
  return { text, images: attachments.flatMap(a => a.kind === 'image' ? [a.base64] : []) };
}
