import type { SimulationEvent, TankAction, TankState } from '@shrimply/shared';

const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3001';

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  pearls: number;
}

export type ClientTankAction =
  | TankAction
  | { type: 'PLACE_DECOR'; decorId: string; x: number; y: number }
  | { type: 'MOVE_DECOR'; placedDecorId: string; x: number; y: number }
  | { type: 'FLIP_DECOR'; placedDecorId: string }
  | { type: 'REMOVE_DECOR'; placedDecorId: string };

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export async function getMe(): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/auth/me');
}

export async function registerUser(params: {
  email: string;
  username: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function loginUser(params: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function logoutUser(): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function getActiveTank(): Promise<{
  tank: TankState;
  events: SimulationEvent[];
  elapsedSeconds: number;
}> {
  return apiRequest('/api/tanks/active');
}

export async function postTankAction(
  tankId: string,
  action: ClientTankAction,
): Promise<{ tank: TankState; events: SimulationEvent[] }> {
  return apiRequest(`/api/tanks/${encodeURIComponent(tankId)}/actions`, {
    method: 'POST',
    body: JSON.stringify(action),
  });
}

export async function buyShopItem(params: {
  kind: 'shrimp' | 'decor' | 'jar' | 'hat';
  itemId: string;
}): Promise<{ ok: boolean; tank: TankState | null }> {
  return apiRequest('/api/shop/buy', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export interface JournalEntryDto {
  speciesId: string;
  displayName: string;
  category: 'real' | 'whimsical';
  tier: string;
  placeholderColor: string;
  discovered: boolean;
  discoveredAt: string | null;
  lore: string | null;
  unlockHint: string;
}

export async function getJournal(): Promise<{
  discoveredCount: number;
  totalCount: number;
  entries: JournalEntryDto[];
}> {
  return apiRequest('/api/journal');
}
