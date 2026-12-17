import type {
  BuyItemRequest,
  JournalResponse,
  MarketResponse,
  RackResponse,
  SellRequest,
  SellResponse,
  TankAction,
  TankDetailResponse,
  TankSnapshot,
  UserProfile,
} from '@shrimply/shared';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  // Auth
  register(payload: { email: string; username: string; password: string }) {
    return request<{ user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { email: string; password: string }) {
    return request<{ user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  logout() {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },
  me() {
    return request<{ user: UserProfile }>('/api/auth/me');
  },

  // Multi-Tank Rack
  listTanks(options?: { active?: boolean }) {
    const query = options?.active ? '?active=1' : '';
    return request<RackResponse>(`/api/tanks${query}`);
  },
  commissionTank(payload: { name: string; vesselId: string; substrateId: string }) {
    return request<TankDetailResponse>('/api/tanks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getTank(tankId: string, options?: { active?: boolean }) {
    const query = options?.active ? '?active=1' : '';
    return request<TankDetailResponse>(`/api/tanks/${tankId}${query}`);
  },
  sendAction(tankId: string, action: TankAction) {
    return request<TankDetailResponse>(`/api/tanks/${tankId}/actions`, {
      method: 'POST',
      body: JSON.stringify(action),
    });
  },

  // Shop
  buyShopItem(payload: BuyItemRequest) {
    return request<{ user: UserProfile; tank?: TankSnapshot; message: string }>('/api/shop/buy', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Breeder Market
  getMarket() {
    return request<MarketResponse>('/api/market');
  },
  sellShrimp(payload: SellRequest) {
    return request<SellResponse>('/api/market/sell', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  triggerRescue() {
    return request<TankDetailResponse>('/api/market/rescue', { method: 'POST' });
  },

  // Journal
  getJournal() {
    return request<JournalResponse>('/api/journal');
  },
};
