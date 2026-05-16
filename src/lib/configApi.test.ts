import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildApiUrl, configApi, formatManifestJson, parseManifestJson } from './configApi';

const API_BASE_URL = 'http://127.0.0.1:4100';

function mockJsonResponse(status: number, body: unknown) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(JSON.stringify(body)),
  } as Response);
}

describe('configApi helpers', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('joins a base URL and API path without duplicating slashes', () => {
    expect(buildApiUrl('http://127.0.0.1:4100/', '/api/configs')).toBe(
      'http://127.0.0.1:4100/api/configs',
    );
  });

  it('parses and formats manifest JSON consistently', () => {
    const manifest = parseManifestJson('{"schemaVersion":"1.0.0","routes":{"/":{"path":"/"}}}');

    expect(manifest).toEqual({
      schemaVersion: '1.0.0',
      routes: {
        '/': {
          path: '/',
        },
      },
    });
    expect(formatManifestJson(manifest)).toBe(
      '{\n  "schemaVersion": "1.0.0",\n  "routes": {\n    "/": {\n      "path": "/"\n    }\n  }\n}',
    );
  });

  it('throws a readable error when manifest JSON is invalid', () => {
    expect(() => parseManifestJson('{bad')).toThrow('Manifest JSON 格式无效');
  });

  it('lists prod releases with the expected API URL', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      await mockJsonResponse(200, [
        {
          id: 'rel-1',
          version: '2026.05.16-001',
          status: 'candidate',
          gray_percentage: 20,
          updated_at: '2026-05-16T02:00:00.000Z',
        },
      ]),
    );

    const releases = await configApi.listReleases('prod');

    expect(fetch).toHaveBeenCalledWith(`${API_BASE_URL}/api/releases?environment=prod`, {
      headers: {
        'Content-Type': 'application/json',
      },
    });
    expect(releases[0]).toMatchObject({
      id: 'rel-1',
      grayPercentage: 20,
      updatedAt: '2026-05-16T02:00:00.000Z',
    });
  });

  it('posts release creation, promote, gray, and rollback payloads', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        await mockJsonResponse(200, {
          id: 'rel-2',
          version: '2026.05.16-002',
          status: 'draft',
        }),
      )
      .mockResolvedValueOnce(
        await mockJsonResponse(200, {
          id: 'rel-2',
          version: '2026.05.16-002',
          status: 'active',
        }),
      )
      .mockResolvedValueOnce(
        await mockJsonResponse(200, {
          id: 'rel-2',
          version: '2026.05.16-002',
          status: 'candidate',
          grayPercentage: 35,
        }),
      )
      .mockResolvedValueOnce(
        await mockJsonResponse(200, {
          id: 'rel-2',
          version: '2026.05.16-002',
          status: 'rolled_back',
        }),
      );

    await configApi.createRelease({
      version: '2026.05.16-002',
      environment: 'prod',
      manifest: { schemaVersion: '1.0.0' },
    });
    await configApi.promoteRelease('rel-2');
    await configApi.setReleaseGray('rel-2', { percentage: 35 });
    await configApi.rollbackRelease('rel-2', {
      targetVersion: '2026.05.15-001',
      reason: 'smoke failed',
    });

    expect(fetch).toHaveBeenNthCalledWith(1, `${API_BASE_URL}/api/releases`, {
      method: 'POST',
      body: JSON.stringify({
        version: '2026.05.16-002',
        environment: 'prod',
        manifest: { schemaVersion: '1.0.0' },
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });
    expect(fetch).toHaveBeenNthCalledWith(2, `${API_BASE_URL}/api/releases/rel-2/promote`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    });
    expect(fetch).toHaveBeenNthCalledWith(3, `${API_BASE_URL}/api/releases/rel-2/gray`, {
      method: 'POST',
      body: JSON.stringify({ percentage: 35 }),
      headers: {
        'Content-Type': 'application/json',
      },
    });
    expect(fetch).toHaveBeenNthCalledWith(4, `${API_BASE_URL}/api/releases/rel-2/rollback`, {
      method: 'POST',
      body: JSON.stringify({
        targetVersion: '2026.05.15-001',
        reason: 'smoke failed',
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });
  });

  it('uses server release error details when requests fail', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      await mockJsonResponse(409, {
        detail: 'release is already active',
      }),
    );

    await expect(configApi.promoteRelease('rel-3')).rejects.toThrow(
      'release is already active',
    );
  });
});
