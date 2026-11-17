import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

// Things added to a message with the + button.
// Pictures are shown to the model for one reply and are not stored.
// Text files are pasted into the message so any model, including offline ones, can read them.
export type Attachment = { id: string; kind: 'image'; name: string; uri: string; base64: string } | { id: string; kind: 'file'; name: string; text: string };

export const MAX_IMAGES = 2;
const MAX_FILE_BYTES = 200 * 1024; const MAX_IMAGE_BASE64 = 3_500_000;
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
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: true });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!TEXT_FILE.test(asset.name) && !(asset.mimeType || '').startsWith('text/')) throw new Error('Only text files can be attached for now, such as .txt, .md, .csv, .json or code files. PDFs and Word documents aren’t supported yet.');
  if ((asset.size || 0) > MAX_FILE_BYTES) throw new Error('This file is larger than 200 KB. Attach a smaller file or paste the part you need.');
  const text = Platform.OS === 'web' ? await (await fetch(asset.uri)).text() : await new File(asset.uri).text();
  if (!text.trim()) throw new Error('This file is empty.');
  return { id: newId(), kind: 'file', name: asset.name, text };
}

// The message text as it is saved: what was typed, then each file's contents, then a note per picture.
export function composeMessage(typed: string, attachments: Attachment[]) {
  const files = attachments.filter(a => a.kind === 'file').map(a => `File: ${a.name}\n\`\`\`\n${a.kind === 'file' ? a.text : ''}\n\`\`\``);
  const pictures = attachments.filter(a => a.kind === 'image').map(a => `[Picture attached: ${a.name}]`);
  const text = [typed.trim() || (pictures.length && !files.length ? 'What is in this picture?' : files.length ? 'Please read this file.' : ''), ...files, ...pictures].filter(Boolean).join('\n\n');
  return { text, images: attachments.flatMap(a => a.kind === 'image' ? [a.base64] : []) };
}
