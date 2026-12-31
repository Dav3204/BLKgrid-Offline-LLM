import type { CustomerInfo } from 'react-native-purchases';
import { secureStorage } from '@/src/vault';

export type SavedEntitlement = { owner: string; active: boolean; expiresAt: string | null; verifiedAt: string };
const key = (owner: string) => `store_entitlement_${owner}`;
// A snapshot of a real SDK result, never a purchase-button flag or a client-supplied grant.
export async function cacheEntitlement(owner: string, info: CustomerInfo): Promise<SavedEntitlement> {
  const pro = info.entitlements.active.pro;
  const value: SavedEntitlement = { owner, active: !!pro, expiresAt: pro?.expirationDate ?? null, verifiedAt: new Date().toISOString() };
  await secureStorage.set(key(owner), JSON.stringify(value)); return value;
}
export async function readEntitlement(owner: string): Promise<SavedEntitlement | null> {
  try { const raw = await secureStorage.get(key(owner)); const value = raw ? JSON.parse(raw) : null; return value?.owner === owner && typeof value.active === 'boolean' && typeof value.verifiedAt === 'string' ? value : null; } catch { return null; }
}
export function entitlementActive(value: SavedEntitlement | null, owner?: string, now = Date.now()) {
  if (!value || !owner || value.owner !== owner || !value.active || !Number.isFinite(Date.parse(value.verifiedAt)) || Date.parse(value.verifiedAt) > now + 60000) return false;
  return value.expiresAt === null || (Number.isFinite(Date.parse(value.expiresAt)) && Date.parse(value.expiresAt) > now);
}