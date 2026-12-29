import type {
  ApiResponse,
  CareRule,
  EmergencySummary,
  FamilyMember,
  GenericSaltAlternative,
  MedicalRecord,
  PantryGuardrail,
  RecordParseRequest,
  RecordParseResponse,
  SignedUploadResponse,
  SmartCart,
  SymptomLogEntry,
  VoiceParseRequest,
} from '@famly/shared';

export const APP_CONFIG = {
  appName: process.env.EXPO_PUBLIC_APP_NAME || 'FamlyFriend',
  appSlug: process.env.EXPO_PUBLIC_APP_SLUG || 'famlyfriend',
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:8080',
};

export type CatalogSearchPlatformKey =
  | 'tata1mg'
  | 'amazon_pharmacy'
  | 'blinkit'
  | 'zepto'
  | 'firstclub';

export interface CatalogSearchPlatformMatch {
  platform: CatalogSearchPlatformKey;
  title: string;
  packSize: string;
  priceInr: number;
  mrpInr: number;
  inStock: boolean;
  eta: string;
  url: string;
  saltComposition?: string;
  dietaryTags?: string[];
  confidence: number;
}

export interface CatalogSearchAdapterResult {
  platform: CatalogSearchPlatformKey;
  status: 'ok' | 'empty' | 'unavailable';
  items: CatalogSearchPlatformMatch[];
  latencyMs: number;
  fallbackSearchUrl?: string;
  circuitState: 'closed' | 'open' | 'degraded';
  error?: string;
}

export interface CatalogSearchItemGroup {
  intent: {
    raw: string;
    type: 'medicine' | 'grocery';
    canonicalQuery: string;
    qty: string;
  };
  catalogMatch: {
    found: boolean;
    id?: string;
    canonicalName?: string;
    saltComposition?: string;
    packOrUnit?: string;
    dietaryTags?: string[];
  };
  smartSwapSuggestion?: {
    name: string;
    saltComposition: string;
    manufacturer: string;
    priceInr: number;
    packSize: string;
    savingsEstimateInr: number;
    inStock: boolean;
  };
  healthAndRuleFlags: string[];
  platformResults: CatalogSearchAdapterResult[];
  fallbackSearchUrls: Record<string, string>;
  cacheStatus?: 'hit' | 'miss' | 'bypass';
  cacheAgeSeconds?: number;
}

export interface CatalogSearchResponse {
  request: {
    rawQuery: string;
    pincode: string;
    householdRules: string[];
    activeConditions: string[];
    adapterMode: 'mock' | 'live';
  };
  results: CatalogSearchItemGroup[];
  summary: {
    totalIntents: number;
    catalogHits: number;
    catalogMisses: number;
    cacheHits?: number;
    cacheMisses?: number;
    dataSource?: 'firestore' | 'memory';
    cacheTtlSeconds?: number;
    degradedPlatforms: CatalogSearchPlatformKey[];
    totalLatencyMs: number;
  };
}

export interface CatalogSearchHealthResponse {
  ok: boolean;
  service: string;
  adapterMode: 'mock' | 'live';
  storeMode?: 'firestore' | 'memory';
  catalogCollection?: string;
  cacheCollection?: string;
  cacheTtlSeconds?: number;
  adapters: Array<{
    platform: CatalogSearchPlatformKey;
    supportedTypes: Array<'medicine' | 'grocery'>;
    state: 'closed' | 'open' | 'degraded';
    consecutiveFailures: number;
    degradedUntil: string | null;
    lastError: string | null;
  }>;
}

async function request<T>(
  path: string,
  options: RequestInit & { householdId?: string; idToken?: string; timeoutMs?: number } = {}
): Promise<T> {
  const { householdId, idToken, headers, timeoutMs = 2000, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${APP_CONFIG.apiBaseUrl}${path}`, {
      ...rest,
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        ...(householdId ? { 'x-household-id': householdId } : {}),
        ...(idToken ? { authorization: `Bearer ${idToken}` } : {}),
        ...(headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${res.status}: ${text}`);
  }

  const json = (await res.json()) as ApiResponse<T>;
  return json.data;
}

export const apiClient = {
  getConfig: () => request<{ brand: { appName: string; appSlug: string; tagline: string }; region: string; services: string[] }>('/v1/config'),

  // Family service
  listFamily: (householdId?: string) => request<{ householdId: string; members: FamilyMember[] }>('/v1/family', { householdId }),
  createMember: (member: Partial<FamilyMember>, householdId?: string) =>
    request<FamilyMember>('/v1/family', { method: 'POST', body: JSON.stringify(member), householdId }),
  updateMember: (memberId: string, patch: Partial<FamilyMember>, householdId?: string) =>
    request<FamilyMember>(`/v1/family/${memberId}`, { method: 'PATCH', body: JSON.stringify(patch), householdId }),
  deleteMember: (memberId: string, householdId?: string) =>
    request<{ deleted: boolean }>(`/v1/family/${memberId}`, { method: 'DELETE', householdId }),
  listRules: (householdId?: string) => request<{ householdId: string; rules: CareRule[] }>('/v1/rules', { householdId }),
  createRule: (rule: Partial<CareRule>, householdId?: string) =>
    request<CareRule>('/v1/rules', { method: 'POST', body: JSON.stringify(rule), householdId }),

  // Medical service
  listRecords: (memberId?: string, householdId?: string) =>
    request<{ householdId: string; records: MedicalRecord[] }>(
      memberId ? `/v1/records?memberId=${encodeURIComponent(memberId)}` : '/v1/records',
      { householdId }
    ),
  getSignedUploadUrl: (fileName: string, memberId: string, householdId?: string) =>
    request<SignedUploadResponse>('/v1/records/signed-upload', {
      method: 'POST',
      body: JSON.stringify({ fileName, memberId }),
      householdId,
    }),
  parseRecord: (payload: RecordParseRequest, householdId?: string) =>
    request<RecordParseResponse>('/v1/records/parse', {
      method: 'POST',
      body: JSON.stringify(payload),
      householdId,
    }),
  updateRecord: (recordId: string, patch: Partial<MedicalRecord>, householdId?: string) =>
    request<MedicalRecord>(`/v1/records/${encodeURIComponent(recordId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
      householdId,
    }),
  deleteRecord: (recordId: string, householdId?: string) =>
    request<{ deleted: boolean }>(`/v1/records/${encodeURIComponent(recordId)}`, {
      method: 'DELETE',
      householdId,
    }),
  getEmergencySummary: (memberId: string, householdId?: string) =>
    request<EmergencySummary>(`/v1/records/emergency/${encodeURIComponent(memberId)}`, { householdId }),
  listSymptoms: (memberId?: string, householdId?: string) =>
    request<{ householdId: string; summary: string; entries: SymptomLogEntry[] }>(
      memberId ? `/v1/records/symptoms?memberId=${encodeURIComponent(memberId)}` : '/v1/records/symptoms',
      { householdId }
    ),
  addSymptom: (payload: Partial<SymptomLogEntry>, householdId?: string) =>
    request<SymptomLogEntry>('/v1/records/symptoms', {
      method: 'POST',
      body: JSON.stringify(payload),
      householdId,
    }),

  // AI Cart & Voice service
  listVoiceNotes: (householdId?: string) =>
    request<{ householdId: string; voiceNotes: unknown[] }>('/v1/voice-notes', { householdId }),
  markVoiceNoteParsed: (noteId: string, householdId?: string) =>
    request<unknown>(`/v1/voice-notes/${encodeURIComponent(noteId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ parsed: true }),
      householdId,
    }),
  parseVoiceNote: (payload: VoiceParseRequest, householdId?: string) =>
    request<{ intent?: 'cart' | 'symptom'; symptomTag?: string; cart?: SmartCart; aiProvider: string }>('/v1/voice-notes/parse', {
      method: 'POST',
      body: JSON.stringify(payload),
      householdId,
    }),
  listCarts: (householdId?: string) => request<{ householdId: string; carts: SmartCart[] }>('/v1/carts', { householdId }),
  approveCart: (cartId: string, householdId?: string) =>
    request<SmartCart>(`/v1/carts/${encodeURIComponent(cartId)}/approve`, { method: 'POST', householdId }),
  listOrders: (householdId?: string) =>
    request<{ householdId: string; orders: unknown[] }>('/v1/orders', { householdId }),
  createOrder: (payload: Record<string, unknown>, householdId?: string) =>
    request<unknown>('/v1/orders', { method: 'POST', body: JSON.stringify(payload), householdId }),

  // Catalog & Platform Capabilities service
  listPlatforms: () =>
    request<{
      platforms: Array<{
        key: string;
        displayName: string;
        categories: string[];
        searchMode: string;
        enabled: boolean;
      }>;
    }>('/v1/catalog/platforms'),
  searchCatalog: (q: string, platform?: string) =>
    request<{ query: string; count: number; results: unknown[] }>(
      `/v1/catalog/search?q=${encodeURIComponent(q)}${platform ? `&platform=${encodeURIComponent(platform)}` : ''}`
    ),

  // Isolated Catalog Search Service (multi-platform parallel adapters + circuit breaker)
  catalogSearch: (payload: {
    rawQuery: string;
    pincode: string;
    householdRules?: string[];
    activeConditions?: string[];
    bypassCache?: boolean;
  }) =>
    request<CatalogSearchResponse>('/v1/catalog-search', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 4500,
    }),
  getCatalogSearchHealth: async (): Promise<CatalogSearchHealthResponse> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`${APP_CONFIG.apiBaseUrl}/v1/catalog-search/health`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`API ${res.status}`);
      return (await res.json()) as CatalogSearchHealthResponse;
    } finally {
      clearTimeout(timer);
    }
  },

  // Recommendation service
  getDefaultPreferences: () =>
    request<{
      preferences: Array<{ key: string; label: string; description: string }>;
      source: string;
    }>('/v1/recommendations/defaults'),
  filterRecommendations: (items: string[], activeRules: string[], householdId?: string) =>
    request<{ recommendations: unknown[]; aiProvider: string }>('/v1/recommendations/filter', {
      method: 'POST',
      body: JSON.stringify({ items, activeRules }),
      householdId,
    }),
  getOnboardingRefinements: (conditions: string[]) =>
    request<{ conditions: string[]; suggestedRules: string[]; starterItems: string[] }>(
      '/v1/recommendations/onboarding-refinements',
      { method: 'POST', body: JSON.stringify({ conditions }) }
    ),
  listPantryGuardrails: (householdId?: string) =>
    request<{ householdId: string; guardrails: PantryGuardrail[] }>(
      '/v1/recommendations/pantry-guardrails',
      { householdId }
    ),
  dismissPantryGuardrail: (id: string, householdId?: string) =>
    request<PantryGuardrail>(
      `/v1/recommendations/pantry-guardrails/${encodeURIComponent(id)}/dismiss`,
      { method: 'POST', householdId }
    ),

  // Comparison service
  listGenericSwaps: () =>
    request<{ alternatives: GenericSaltAlternative[] }>('/v1/compare/generic-swaps'),
  compareProduct: (query: string) =>
    request<{ query: string; bestOffer: unknown; offers: unknown[] }>('/v1/compare/product', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),
  compareSplitCart: (items: string[]) =>
    request<{ itemsRequested: number; totalPriceInr: number; totalSavingsInr: number; allocation: Record<string, unknown[]> }>(
      '/v1/compare/split-cart',
      { method: 'POST', body: JSON.stringify({ items }) }
    ),

  // Onboarding service
  sendOtp: (phone: string) =>
    request<{ phone: string; sent: boolean; devHint?: string }>('/v1/onboarding/otp/send', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
  verifyOtp: (phone: string, code: string) =>
    request<{ householdId: string; verified: boolean }>('/v1/onboarding/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone, code }),
    }),
  getOnboardingStatus: (householdId?: string) =>
    request<{ householdId: string; verified: boolean; enabledModules: string[] }>('/v1/onboarding/status', {
      householdId,
    }),
  updateOnboardingModules: (enabledModules: string[], householdId?: string) =>
    request<{ householdId: string; enabledModules: string[] }>('/v1/onboarding/modules', {
      method: 'POST',
      body: JSON.stringify({ enabledModules }),
      householdId,
    }),

  // Notification service
  listNotifications: (householdId?: string) =>
    request<{
      householdId: string;
      unreadCount: number;
      notifications: Array<{
        id: string;
        type: string;
        priority: 'high' | 'normal';
        title: string;
        body: string;
        targetTab: 'CartTab' | 'HealthTab' | 'HomeTab';
        read: boolean;
        createdAt: string;
      }>;
    }>('/v1/notifications', { householdId }),
  markNotificationRead: (id: string, householdId?: string) =>
    request<{ id: string; read: boolean }>(`/v1/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      householdId,
    }),
  markAllNotificationsRead: (householdId?: string) =>
    request<{ updated: number }>('/v1/notifications/read-all', {
      method: 'POST',
      householdId,
    }),
};
