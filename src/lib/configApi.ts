const DEFAULT_API_BASE_URL = 'http://127.0.0.1:4100';

export type JsonRecord = Record<string, unknown>;

export interface ConfigItem {
  id: string;
  name: string;
  environment?: string;
  status?: string;
  updatedAt?: string;
  createdAt?: string;
  publishedAt?: string | null;
  manifest?: JsonRecord;
}

export interface ConfigPayload {
  name: string;
  environment?: string;
  manifest: JsonRecord;
}

export type ReleaseStatus = 'active' | 'candidate' | 'draft' | 'failed' | 'rolled_back';

export interface ReleaseItem {
  id: string;
  version: string;
  environment?: string;
  status: ReleaseStatus;
  grayPercentage?: number;
  manifest?: JsonRecord;
  createdAt?: string;
  updatedAt?: string;
  promotedAt?: string | null;
  rolledBackAt?: string | null;
  notes?: string;
}

export interface ReleasePayload {
  version: string;
  environment?: string;
  manifest?: JsonRecord;
  notes?: string;
}

export interface GrayReleasePayload {
  percentage: number;
}

export interface RollbackReleasePayload {
  targetVersion?: string;
  reason?: string;
}

export function getApiBaseUrl(): string {
  return import.meta.env.VITE_CONFIG_API_BASE_URL || DEFAULT_API_BASE_URL;
}

export function buildApiUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export function parseManifestJson(value: string): JsonRecord {
  try {
    const parsed: unknown = JSON.parse(value);

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Manifest JSON 必须是对象');
    }

    return parsed as JsonRecord;
  } catch (error) {
    if (error instanceof Error && error.message === 'Manifest JSON 必须是对象') {
      throw error;
    }

    throw new Error('Manifest JSON 格式无效');
  }
}

export function formatManifestJson(value: unknown): string {
  return JSON.stringify(value ?? {}, null, 2);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(buildApiUrl(getApiBaseUrl(), path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : data && typeof data === 'object' && 'message' in data
          ? String((data as { message: unknown }).message)
        : `请求失败：${response.status}`;
    throw new Error(message);
  }

  return data as T;
}

function normalizeConfig(item: ConfigItem & {
  created_at?: string;
  updated_at?: string;
  published_at?: string | null;
}): ConfigItem {
  return {
    ...item,
    createdAt: item.createdAt || item.created_at,
    updatedAt: item.updatedAt || item.updated_at,
    publishedAt: item.publishedAt ?? item.published_at,
  };
}

function normalizeRelease(item: ReleaseItem & {
  created_at?: string;
  updated_at?: string;
  promoted_at?: string | null;
  rolled_back_at?: string | null;
  gray_percentage?: number;
}): ReleaseItem {
  return {
    ...item,
    createdAt: item.createdAt || item.created_at,
    updatedAt: item.updatedAt || item.updated_at,
    promotedAt: item.promotedAt ?? item.promoted_at,
    rolledBackAt: item.rolledBackAt ?? item.rolled_back_at,
    grayPercentage: item.grayPercentage ?? item.gray_percentage,
  };
}

export const configApi = {
  listConfigs: async () => (await request<ConfigItem[]>('/api/configs')).map(normalizeConfig),
  createConfig: (payload: ConfigPayload) =>
    request<ConfigItem>('/api/configs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then(normalizeConfig),
  updateConfig: (id: string, payload: Partial<ConfigPayload>) =>
    request<ConfigItem>(`/api/configs/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }).then(normalizeConfig),
  deleteConfig: (id: string) =>
    request<{ ok?: boolean }>(`/api/configs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  publishConfig: (id: string) =>
    request<unknown>(`/api/configs/${encodeURIComponent(id)}/publish`, {
      method: 'POST',
    }),
  getActiveManifest: (environment: string) =>
    request<unknown>(
      `/api/h5/manifest/active?environment=${encodeURIComponent(environment)}`,
    ),
  listReleases: async (environment = 'prod') =>
    (
      await request<ReleaseItem[]>(
        `/api/releases?environment=${encodeURIComponent(environment)}`,
      )
    ).map(normalizeRelease),
  createRelease: (payload: ReleasePayload) =>
    request<ReleaseItem>('/api/releases', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then(normalizeRelease),
  promoteRelease: (id: string) =>
    request<ReleaseItem>(`/api/releases/${encodeURIComponent(id)}/promote`, {
      method: 'POST',
    }).then(normalizeRelease),
  setReleaseGray: (id: string, payload: GrayReleasePayload) =>
    request<ReleaseItem>(`/api/releases/${encodeURIComponent(id)}/gray`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then(normalizeRelease),
  rollbackRelease: (id: string, payload?: RollbackReleasePayload) =>
    request<ReleaseItem>(`/api/releases/${encodeURIComponent(id)}/rollback`, {
      method: 'POST',
      body: payload ? JSON.stringify(payload) : undefined,
    }).then(normalizeRelease),
};

export function getActiveManifestUrl(environment: string): string {
  return buildApiUrl(
    getApiBaseUrl(),
    `/api/h5/manifest/active?environment=${encodeURIComponent(environment)}`,
  );
}
