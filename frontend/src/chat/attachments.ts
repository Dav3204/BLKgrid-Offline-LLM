import { Platform } from 'react-native';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import { File, FileMode } from 'expo-file-system';
import { pickDocument, pickPhotos } from '@/src/utils/pickers';

// Things added to a message with the + button.
// Pictures are shown to the model for one reply and are not stored.
// Text files are pasted into the message so any model, including offline ones, can read them.
export type Attachment = { id: string; kind: 'image'; name: string; uri: string; base64: string } | { id: string; kind: 'file'; name: string; text: string; size?: number };

export const MAX_IMAGES = 20; export const MAX_ITEMS = 24;
// Selection limit, NOT a full-file cloud upload. Never allocate or upload a multi-GB file.
export const MAX_FILE_BYTES = 15 * 1024 * 1024 * 1024; const READ_BYTES = 200 * 1024;
export const MAX_MESSAGE_CHARS = 12000;
const ARCHIVE = /\.(zip|zipx|rar|7z|tar|gz|tgz|bz2|xz)$/i; const PICTURE_EDGE = 1024;
const TEXT_FILE = /\.(txt|md|markdown|csv|tsv|json|xml|yaml|yml|html?|css|js|jsx|ts|tsx|py|java|kt|swift|c|h|cpp|cs|go|rs|rb|php|sql|sh|log|ini|toml|env)$/i;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// Pictures of any size can be chosen: each one is made smaller on the phone before it is sent,
// which keeps even 20 pictures quick to send.
export async function pickImages(limit: number): Promise<Attachment[]> {
  // The system photo picker shares only the chosen pictures, so no photo-library permission is needed.
  if (limit < 1) throw new Error('You can attach up to 20 pictures per message.');
  const result = await pickPhotos({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: limit > 1, selectionLimit: Math.min(limit, MAX_IMAGES), exif: false });
  if (result.canceled) return [];
  const out: Attachment[] = [];
  for (const asset of result.assets.slice(0, limit)) {
    if (asset.fileSize && asset.fileSize > MAX_FILE_BYTES) throw new Error('This picture exceeds the 15 GB file-selection limit.');
    const wide = (asset.width || 0) >= (asset.height || 0);
    const actions = Math.max(asset.width || 0, asset.height || 0) > PICTURE_EDGE ? [{ resize: wide ? { width: PICTURE_EDGE } : { height: PICTURE_EDGE } }] : [];
    const small = await manipulateAsync(asset.uri, actions, { compress: 0.6, format: SaveFormat.JPEG, base64: true }).catch(() => null);
    if (!small?.base64) throw new Error(`${asset.fileName || 'A picture'} could not be read. Try another one.`);
    if (small.base64.length > 1_000_000) throw new Error('This picture is still too large after resizing. Choose a smaller version.');
    out.push({ id: newId(), kind: 'image', name: asset.fileName || 'Picture', uri: small.uri, base64: small.base64 });
  }
  return out;
}

export async function pickTextFile(): Promise<Attachment | null> {
  const result = await pickDocument({ type: '*/*', multiple: false, copyToCacheDirectory: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (ARCHIVE.test(asset.name) || /zip|compressed|x-tar|x-rar/i.test(asset.mimeType || '')) throw new Error('ZIP and other compressed files can’t be attached. Unzip it and attach the file you need.');
  if (!TEXT_FILE.test(asset.name) && !(asset.mimeType || '').startsWith('text/')) throw new Error('Only text files can be attached for now, such as .txt, .md, .csv, .json or code files. PDFs and Word documents aren’t supported yet.');
  let size = asset.size || 0; let bytes: Uint8Array;
  if (Platform.OS === 'web') {
    const blob = asset.file ?? await (await fetch(asset.uri)).blob(); size = blob.size;
    if (size > MAX_FILE_BYTES) throw new Error('This file is larger than 15 GB. Attach a smaller file.');
    bytes = new Uint8Array(await blob.slice(0, READ_BYTES).arrayBuffer());
  } else {
    const file = new File(asset.uri); size = file.size || size;
    if (size > MAX_FILE_BYTES) throw new Error('This file is larger than 15 GB. Attach a smaller file.');
    const handle = file.open(FileMode.ReadOnly);
    try { bytes = await handle.readBytes(Math.min(size, READ_BYTES)); } finally { handle.close(); }
  }
  let text = new TextDecoder().decode(bytes);
  if (text.includes('\u0000')) throw new Error('This file contains binary data, not readable text. Choose a text export instead.');
  if (!text.trim()) throw new Error('This file is empty.');
  // Say so in the message itself, so the model and the reader both know the file was cut.
  if (size > READ_BYTES) text = `${text}\n[Only the first 200 KB of this file is included. The file is ${size >= 1073741824 ? `${(size / 1073741824).toFixed(1)} GB` : `${(size / 1048576).toFixed(1)} MB`} in total.]`;
  return { id: newId(), kind: 'file', name: asset.name.slice(0, 120), text, size };
}

// The message text as it is saved: what was typed, then each file's contents, then a note per picture.
export function composeMessage(typed: string, attachments: Attachment[]) {
  const files = attachments.filter(a => a.kind === 'file');
  const pictures = attachments.filter(a => a.kind === 'image').map(a => `[Picture attached: ${a.name.slice(0, 120)}]`);
  const prompt = typed.trim() || (pictures.length && !files.length ? 'What is in these pictures?' : files.length ? 'Please read these file excerpts.' : '');
  const budget = MAX_MESSAGE_CHARS - prompt.length - pictures.join('\n\n').length - attachments.length * 220 - 100;
  if (files.length && budget < files.length * 128) throw new Error('Shorten your message or attach fewer files so there is room for readable excerpts.');
  const each = files.length ? Math.floor(budget / files.length) : 0;
  const chunks = files.map(file => `File: ${file.name.slice(0, 120)}\n\`\`\`\n${file.text.slice(0, each)}\n\`\`\`${file.text.length > each ? '\n[Excerpt only. The rest of this file was not sent.]' : ''}`);
  const text = [prompt, ...chunks, ...pictures].filter(Boolean).join('\n\n');
  if (text.length > MAX_MESSAGE_CHARS) throw new Error('Shorten your message to make room for the attachments.');
  return { text, images: attachments.flatMap(a => a.kind === 'image' ? [a.base64] : []) };
}
