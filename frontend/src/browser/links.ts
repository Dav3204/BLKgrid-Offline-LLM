import { secureStorage } from '@/src/vault';
import { sourceUrl } from './urls';
export type WebsiteLink = { id: string; title: string; url: string };
const key = (owner: string) => `browser_links_${owner}`;
export async function readLinks(owner: string): Promise<WebsiteLink[]> {
  const raw = await secureStorage.get(key(owner));
  if (!raw) return [];
  const list = JSON.parse(raw);
  if (!Array.isArray(list)) return [];
  return list.slice(0, 30).flatMap(item => {
    try { return typeof item.id === 'string' && typeof item.title === 'string' ? [{ id: item.id, title: item.title.slice(0, 60), url: sourceUrl(item.url) }] : []; } catch { return []; }
  });
}
export function writeLinks(owner: string, links: WebsiteLink[]) { return secureStorage.set(key(owner), JSON.stringify(links)); }
