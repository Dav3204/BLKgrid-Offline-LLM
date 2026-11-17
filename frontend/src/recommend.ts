// Model finder: a short questionnaire mapped to a real, downloadable GGUF model.
// Sizes and links were checked against the published files on Hugging Face.

// minGb: phone memory the model needs to run comfortably.
export type Recommended = { minGb: number; id: string; name: string; maker: string; size: string; bytes: number; ram: string; url: string; page: string; fileName: string; good: string };

const hf = (repo: string, file: string) => ({ url: `https://huggingface.co/${repo}/resolve/main/${file}?download=true`, page: `https://huggingface.co/${repo}`, fileName: file });

export const catalogue: Record<string, Recommended> = {
  'qwen-0.5b': { minGb: 4, id: 'qwen-0.5b', name: 'Qwen 2.5 · 0.5B', maker: 'Alibaba', size: '0.5 GB', bytes: 491400032, ram: 'almost any phone', good: 'The lightest option. Quick, short answers on almost any phone.', ...hf('Qwen/Qwen2.5-0.5B-Instruct-GGUF', 'qwen2.5-0.5b-instruct-q4_k_m.gguf') },
  'llama-1b': { minGb: 4, id: 'llama-1b', name: 'Llama 3.2 · 1B', maker: 'Meta', size: '0.8 GB', bytes: 807694464, ram: 'phones with 4 GB of memory or more', good: 'Small and fast. Great for everyday questions and quick drafts.', ...hf('bartowski/Llama-3.2-1B-Instruct-GGUF', 'Llama-3.2-1B-Instruct-Q4_K_M.gguf') },
  'qwen-coder-1.5b': { minGb: 4, id: 'qwen-coder-1.5b', name: 'Qwen 2.5 Coder · 1.5B', maker: 'Alibaba', size: '1.1 GB', bytes: 1117320768, ram: 'phones with 4 GB of memory or more', good: 'A compact model trained for code. Explains, writes and fixes snippets.', ...hf('Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF', 'qwen2.5-coder-1.5b-instruct-q4_k_m.gguf') },
  'gemma-2b': { minGb: 8, id: 'gemma-2b', name: 'Gemma 2 · 2B', maker: 'Google', size: '1.7 GB', bytes: 1708582752, ram: 'phones with 6 to 8 GB of memory or more', good: 'A quick all-rounder with clear, well-organised answers.', ...hf('bartowski/gemma-2-2b-it-GGUF', 'gemma-2-2b-it-Q4_K_M.gguf') },
  'qwen-coder-3b': { minGb: 8, id: 'qwen-coder-3b', name: 'Qwen 2.5 Coder · 3B', maker: 'Alibaba', size: '1.9 GB', bytes: 1929903360, ram: 'phones with 6 to 8 GB of memory or more', good: 'Stronger coding help: longer functions, debugging and explanations.', ...hf('bartowski/Qwen2.5-Coder-3B-Instruct-GGUF', 'Qwen2.5-Coder-3B-Instruct-Q4_K_M.gguf') },
  'llama-3b': { minGb: 8, id: 'llama-3b', name: 'Llama 3.2 · 3B', maker: 'Meta', size: '2.0 GB', bytes: 2019377696, ram: 'phones with 6 to 8 GB of memory or more', good: 'A balanced everyday model. Good at writing, summaries and conversation.', ...hf('bartowski/Llama-3.2-3B-Instruct-GGUF', 'Llama-3.2-3B-Instruct-Q4_K_M.gguf') },
  'phi-3.5': { minGb: 8, id: 'phi-3.5', name: 'Phi 3.5 Mini', maker: 'Microsoft', size: '2.4 GB', bytes: 2393232672, ram: 'phones with 8 GB of memory or more', good: 'The most capable of these. Better reasoning and longer answers, a little slower.', ...hf('bartowski/Phi-3.5-mini-instruct-GGUF', 'Phi-3.5-mini-instruct-Q4_K_M.gguf') },
  // Larger, desktop-class models for high-memory phones and tablets.
  'qwen-coder-7b': { minGb: 12, id: 'qwen-coder-7b', name: 'Qwen 2.5 Coder · 7B', maker: 'Alibaba', size: '4.7 GB', bytes: 4683074336, ram: 'phones with 12 GB of memory or more', good: 'A desktop-class coding model. Handles longer programs and harder bugs.', ...hf('bartowski/Qwen2.5-Coder-7B-Instruct-GGUF', 'Qwen2.5-Coder-7B-Instruct-Q4_K_M.gguf') },
  'llama-8b': { minGb: 12, id: 'llama-8b', name: 'Llama 3.1 · 8B', maker: 'Meta', size: '4.9 GB', bytes: 4920739232, ram: 'phones with 12 GB of memory or more', good: 'The kind of model people run on a PC. Noticeably smarter writing and reasoning.', ...hf('bartowski/Meta-Llama-3.1-8B-Instruct-GGUF', 'Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf') },
  'mistral-nemo-12b': { minGb: 16, id: 'mistral-nemo-12b', name: 'Mistral Nemo · 12B', maker: 'Mistral AI and NVIDIA', size: '7.5 GB', bytes: 7477208192, ram: 'phones with 14 GB of memory or more', good: 'A large PC-class model with strong reasoning and long answers. Slower, and needs a lot of memory.', ...hf('bartowski/Mistral-Nemo-Instruct-2407-GGUF', 'Mistral-Nemo-Instruct-2407-Q4_K_M.gguf') },
  'qwen-14b': { minGb: 16, id: 'qwen-14b', name: 'Qwen 2.5 · 14B', maker: 'Alibaba', size: '9.0 GB', bytes: 8988110976, ram: 'phones with 16 GB of memory', good: 'The largest option here. Best answers, slowest replies. Close other apps before using it.', ...hf('bartowski/Qwen2.5-14B-Instruct-GGUF', 'Qwen2.5-14B-Instruct-Q4_K_M.gguf') },
};

// The two small models the Free plan may download.
export const FREE_OFFLINE = ['qwen-0.5b', 'llama-1b'];
export const isFreeOfflineFile = (fileName: string) => FREE_OFFLINE.some(id => catalogue[id].fileName === fileName);

export type Question = { id: 'use' | 'device' | 'storage' | 'priority' | 'network'; title: string; hint: string; multi?: boolean; options: { id: string; label: string; detail: string }[] };

export const questions: Question[] = [
  { id: 'use', title: 'What will you use it for?', hint: 'Choose everything that fits.', multi: true, options: [
    { id: 'chat', label: 'Everyday questions', detail: 'Quick answers and conversation' },
    { id: 'writing', label: 'Writing', detail: 'Emails, messages and ideas' },
    { id: 'coding', label: 'Coding', detail: 'Write, explain and fix code' },
    { id: 'study', label: 'Study and research', detail: 'Explain topics and summarise' },
  ] },
  { id: 'device', title: 'Which phone are you using?', hint: 'This decides how large a model can run smoothly.', options: [
    { id: 'max', label: 'A high-memory phone or tablet', detail: '14 GB memory or more' },
    { id: 'high', label: 'A top-end flagship phone', detail: '12 GB memory' },
    { id: 'pro', label: 'A newer Pro or flagship phone', detail: 'Roughly the last two years · 8 GB memory' },
    { id: 'recent', label: 'A recent standard phone', detail: 'Roughly the last three years · 6 GB memory' },
    { id: 'older', label: 'An older or budget phone', detail: '4 GB memory or less' },
    { id: 'unsure', label: 'I’m not sure', detail: 'We’ll pick a safe option' },
  ] },
  { id: 'storage', title: 'How much free space do you have?', hint: 'Models are large files. Check in your phone’s Storage settings.', options: [
    { id: 'huge', label: 'More than 12 GB', detail: 'Room for the largest models' },
    { id: 'high', label: 'More than 5 GB', detail: 'Room for a larger model' },
    { id: 'mid', label: '2 to 5 GB', detail: 'Room for a mid-size model' },
    { id: 'low', label: 'Less than 2 GB', detail: 'A small model is best' },
  ] },
  { id: 'priority', title: 'What matters most to you?', hint: 'Bigger models are smarter but slower.', options: [
    { id: 'speed', label: 'Fast replies', detail: 'Short waits, lighter on battery' },
    { id: 'balanced', label: 'A balance', detail: 'Good answers at a comfortable pace' },
    { id: 'quality', label: 'The best answers', detail: 'I don’t mind waiting a little' },
  ] },
  { id: 'network', title: 'How do you want to work?', hint: 'Offline models never send your chats anywhere.', options: [
    { id: 'offline', label: 'Offline only', detail: 'Everything stays on this phone' },
    { id: 'both', label: 'Offline and cloud', detail: 'On-device first, cloud when I add a key' },
    { id: 'cloud', label: 'Mostly cloud', detail: 'I’ll use my own API keys' },
  ] },
];

export type Answers = Partial<Record<Question['id'], string[]>>;

export function recommend(answers: Answers): { model: Recommended; why: string[]; cloud: string | null; memoryGb: number } {
  const has = (q: Question['id'], id: string) => !!answers[q]?.includes(id);
  // Tiers: 0 small, 1 mid, 2 capable, 3 desktop-class (12 GB), 4 largest (14 GB+).
  const deviceTier = has('device', 'max') ? 4 : has('device', 'high') ? 3 : has('device', 'pro') ? 2 : has('device', 'older') ? 0 : 1;
  const storageTier = has('storage', 'huge') ? 4 : has('storage', 'high') ? 3 : has('storage', 'low') ? 0 : 1;
  let tier = Math.min(deviceTier, storageTier === 3 && deviceTier < 3 ? 2 : storageTier);
  if (has('priority', 'speed')) tier = Math.max(0, tier - 1);
  if (has('priority', 'balanced')) tier = Math.min(tier, tier >= 3 ? 3 : 1);
  const coding = has('use', 'coding');
  const tiny = deviceTier === 0 && storageTier === 0 && has('priority', 'speed');
  const id = tiny ? 'qwen-0.5b'
    : tier === 0 ? (coding ? 'qwen-coder-1.5b' : 'llama-1b')
    : tier === 1 ? (coding ? 'qwen-coder-3b' : has('priority', 'speed') ? 'gemma-2b' : 'llama-3b')
    : tier === 2 ? (coding ? 'qwen-coder-3b' : 'phi-3.5')
    : tier === 3 ? (coding ? 'qwen-coder-7b' : 'llama-8b')
    : (coding ? 'qwen-coder-7b' : 'mistral-nemo-12b');
  const model = catalogue[id];
  const why = [
    deviceTier === 0 ? 'Sized for phones with less memory.' : deviceTier >= 3 ? 'Your phone has enough memory for a desktop-class model.' : deviceTier === 2 ? 'Your phone can handle a more capable model.' : 'A comfortable fit for most recent phones.',
    `Needs ${model.size} of space, which fits what you have free.`,
    coding ? 'Tuned for the coding help you asked for.' : has('priority', 'speed') ? 'Chosen for quick replies.' : has('priority', 'quality') ? 'Chosen for stronger answers.' : 'A balance of speed and answer quality.',
  ];
  const cloud = has('network', 'offline') ? null
    : coding ? 'For bigger coding tasks you can also add an Anthropic or OpenAI key in API keys.'
    : has('use', 'study') ? 'For live web answers with sources you can also add a Perplexity key in API keys.'
    : 'For harder questions you can also add an OpenAI, Anthropic or Gemini key in API keys.';
  return { model, why, cloud, memoryGb: [4, 8, 8, 12, 16][deviceTier] };
}
