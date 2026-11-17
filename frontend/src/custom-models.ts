// Models the user sets up themselves (any OpenAI-compatible service).
// Saved only on this device, encrypted, including the API key.
import { secureStorage } from './vault';

export type CustomModel = { id: string; name: string; model: string; baseUrl: string; key: string };
const slot = (userId: string) => `blkgrid_custom_models_${userId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

export async function readCustomModels(userId: string): Promise<CustomModel[]> {
  try { const raw = await secureStorage.get(slot(userId)); return raw ? JSON.parse(raw) : []; } catch { return []; }
}
export const writeCustomModels = (userId: string, models: CustomModel[]) => secureStorage.set(slot(userId), JSON.stringify(models));
