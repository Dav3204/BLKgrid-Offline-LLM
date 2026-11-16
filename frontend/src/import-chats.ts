// Reads chat exports from other AI apps. Everything is parsed on the device;
// only the resulting conversations are saved.
export type ImportSource = 'chatgpt' | 'claude' | 'gemini' | 'grok';
export type ImportedChat = { title: string; messages: { role: 'user' | 'assistant'; content: string }[] };

export const sources: { id: ImportSource; name: string; file: string; steps: string[] }[] = [
  { id: 'chatgpt', name: 'ChatGPT', file: 'conversations.json', steps: ['In ChatGPT open Settings, then Data controls, then Export data.', 'Open the email from OpenAI and download the zip file.', 'In the Files app, tap the zip to unzip it.', 'Choose conversations.json below.'] },
  { id: 'claude', name: 'Claude', file: 'conversations.json', steps: ['In Claude open Settings, then Privacy, then Export data.', 'Open the email from Anthropic and download the zip file.', 'In the Files app, tap the zip to unzip it.', 'Choose conversations.json below.'] },
  { id: 'gemini', name: 'Gemini', file: 'MyActivity.json', steps: ['Go to takeout.google.com and deselect everything.', 'Select My Activity, tap “Multiple formats” and set Activity records to JSON. Tap “All activity data included” and keep only Gemini Apps.', 'Create the export, download the zip and unzip it in the Files app.', 'Choose MyActivity.json from the Gemini Apps folder below.'] },
  { id: 'grok', name: 'Grok', file: 'the .json file with your chats', steps: ['In Grok open Settings, then Data controls, then Download your data.', 'Download the zip file when it is ready.', 'In the Files app, tap the zip to unzip it.', 'Choose the .json file that contains your conversations below.'] },
];

const MAX_TEXT = 20000; const MAX_MESSAGES = 400;
const clean = (value: unknown) => (typeof value === 'string' ? value : '').trim().slice(0, MAX_TEXT);
const role = (value: unknown): 'user' | 'assistant' | null => { const v = String(value || '').toLowerCase(); return v === 'user' || v === 'human' ? 'user' : v === 'assistant' || v === 'model' || v === 'ai' || v === 'grok' ? 'assistant' : null; };
const stripHtml = (html: string) => html.replace(/<(br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
const finish = (title: unknown, messages: ImportedChat['messages']): ImportedChat | null => { const kept = messages.filter(m => m.content).slice(-MAX_MESSAGES); return kept.length ? { title: clean(title).slice(0, 48) || kept[0].content.slice(0, 48), messages: kept } : null; };

function chatgpt(data: any): (ImportedChat | null)[] {
  return (Array.isArray(data) ? data : []).map(conv => {
    const mapping = conv?.mapping || {}; const chain: any[] = []; let node = mapping[conv?.current_node];
    // Follow the branch the user last saw, from the newest message back to the first.
    for (let guard = 0; node && guard < 5000; guard++) { chain.unshift(node.message); node = mapping[node.parent]; }
    return finish(conv?.title, chain.flatMap(m => { const r = role(m?.author?.role); const text = clean((m?.content?.parts || []).filter((p: unknown) => typeof p === 'string').join('\n')); return r && text ? [{ role: r, content: text }] : []; }));
  });
}
function claude(data: any): (ImportedChat | null)[] {
  return (Array.isArray(data) ? data : []).map(conv => finish(conv?.name, (conv?.chat_messages || []).flatMap((m: any) => { const r = role(m?.sender); const text = clean(m?.text || (m?.content || []).map((part: any) => part?.text || '').join('\n')); return r && text ? [{ role: r, content: text }] : []; })));
}
function grok(data: any): (ImportedChat | null)[] {
  const list = Array.isArray(data) ? data : data?.conversations || [];
  return list.map((entry: any) => { const conv = entry?.conversation || entry; const responses = entry?.responses || conv?.responses || conv?.messages || [];
    return finish(conv?.title, responses.flatMap((item: any) => { const m = item?.response || item; const r = role(m?.sender || m?.role || m?.author); const text = clean(m?.message || m?.content || m?.text); return r && text ? [{ role: r, content: text }] : []; })); });
}
// Google records each prompt separately, so prompts from the same day become one chat.
function gemini(data: any): (ImportedChat | null)[] {
  const days = new Map<string, ImportedChat['messages']>();
  for (const item of [...(Array.isArray(data) ? data : [])].reverse()) {
    const prompt = clean(String(item?.title || '').replace(/^Prompted\s*/i, '')); if (!prompt) continue;
    const answer = clean(stripHtml((item?.safeHtmlItem || []).map((part: any) => part?.html || '').join('\n')));
    const day = String(item?.time || '').slice(0, 10) || 'Gemini';
    const messages = days.get(day) || []; messages.push({ role: 'user', content: prompt }); if (answer) messages.push({ role: 'assistant', content: answer }); days.set(day, messages);
  }
  return [...days].map(([day, messages]) => finish(`Gemini · ${day}`, messages));
}

export function parseExport(source: ImportSource, text: string): ImportedChat[] {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('This file isn’t a JSON export. Unzip the download first, then choose the .json file.'); }
  const chats = ({ chatgpt, claude, grok, gemini })[source](data).filter((c): c is ImportedChat => !!c);
  if (!chats.length) throw new Error('No conversations were found in this file. Check that you chose the right file for this app.');
  return chats;
}
