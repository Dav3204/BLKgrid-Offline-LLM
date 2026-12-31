// Navigation never executes app schemes, scripts, files, or URL credentials.
export function websiteUrl(value: string): string {
  const raw = value.trim();
  if (!raw || raw.length > 2000 || /[\s\u0000-\u001f\\]/.test(raw)) throw new Error('Enter a website address, such as https://example.com.');
  const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.') || url.hostname.endsWith('.local')) throw new Error('Use a public HTTPS website without a username or password in the address.');
  return url.href;
}

export function isWebsite(value: string): boolean { try { websiteUrl(value); return value.startsWith('https://'); } catch { return false; } }
export function freeSearch(query: string): string { return `https://duckduckgo.com/?q=${encodeURIComponent(query.trim().slice(0, 500))}&kp=1`; }
export function addressDestination(value: string): string {
  const text = value.trim();
  if (!text) throw new Error('Enter a search or website address.');
  if (/^[a-z][a-z\d+.-]*:/i.test(text) || (!/\s/.test(text) && text.includes('.'))) return websiteUrl(text);
  return freeSearch(text);
}
// Do not copy query strings / fragments, which can include login tokens, into a chat or saved shortcut.
export function sourceUrl(value: string): string { const url = new URL(websiteUrl(value)); url.search = ''; url.hash = ''; return url.href.slice(0, 1000); }
