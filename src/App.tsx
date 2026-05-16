import { FormEvent, useEffect, useMemo, useState } from 'react';

import {
  ConfigItem,
  ReleaseItem,
  configApi,
  formatManifestJson,
  getActiveManifestUrl,
  parseManifestJson,
} from './lib/configApi';

const DEFAULT_MANIFEST = {
  schemaVersion: '1.0.0',
  appId: 'hybrid-h5',
  configVersion: 'config-2026.05.15-001',
  environment: 'prod',
  stableVersion: '2026.05.15-001',
  rollbackVersion: '2026.05.15-001',
  blacklistVersions: [],
  grayRules: {
    percentage: 0,
    salt: 'prod',
    includeUserIds: [],
    excludeUserIds: [],
  },
  assets: {
    serviceBaseUrl: 'http://127.0.0.1:3109',
    basePath: '/hybird',
    staticAssetPath: '/_next/static',
    healthCheckPath: '/api/health',
  },
  routes: {
    '/': {
      delivery: 'remote',
      path: '/',
      minAppVersion: '0.0.0',
      requiredBridgeMethods: [],
    },
    '/category': {
      delivery: 'remote',
      path: '/category',
      minAppVersion: '0.0.0',
      requiredBridgeMethods: [],
    },
    '/cart': {
      delivery: 'remote',
      path: '/cart',
      minAppVersion: '0.0.0',
      requiredBridgeMethods: [],
    },
    '/profile': {
      delivery: 'remote',
      path: '/profile',
      minAppVersion: '0.0.0',
      requiredBridgeMethods: [],
    },
  },
  remoteConfig: {
    appConfigUrl: '/config/app-config.json',
  },
};

function summarize(value: unknown): string {
  return JSON.stringify(value ?? {}, null, 2);
}

function formatDate(value?: string): string {
  if (!value) {
    return '-';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString('zh-CN', {
    hour12: false,
  });
}

function getReleaseStatusLabel(status?: string): string {
  switch (status) {
    case 'active':
      return 'active';
    case 'candidate':
      return 'candidate';
    case 'draft':
      return 'draft';
    case 'failed':
      return 'failed';
    case 'rolled_back':
      return 'rolled_back';
    default:
      return status || '-';
  }
}

export default function App() {
  const [configs, setConfigs] = useState<ConfigItem[]>([]);
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('prod');
  const [releaseEnvironment, setReleaseEnvironment] = useState('prod');
  const [manifestText, setManifestText] = useState(formatManifestJson(DEFAULT_MANIFEST));
  const [loading, setLoading] = useState(false);
  const [releaseLoading, setReleaseLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [releaseSavingId, setReleaseSavingId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [releaseMessage, setReleaseMessage] = useState('');
  const [releaseError, setReleaseError] = useState('');
  const [grayPercentages, setGrayPercentages] = useState<Record<string, string>>({});
  const [rollbackTargets, setRollbackTargets] = useState<Record<string, string>>({});
  const [rollbackReasons, setRollbackReasons] = useState<Record<string, string>>({});
  const [publishResult, setPublishResult] = useState<{
    url: string;
    publishSummary: string;
    activeSummary: string;
  } | null>(null);

  const selectedConfig = useMemo(
    () => configs.find((config) => config.id === selectedId),
    [configs, selectedId],
  );
  const activeConfigs = useMemo(
    () => configs.filter((config) => config.status === 'active'),
    [configs],
  );

  function buildPayload() {
    const manifest = parseManifestJson(manifestText);
    const payload = {
      name: name.trim(),
      environment: environment.trim() || 'prod',
      manifest,
    };

    if (!payload.name) {
      throw new Error('请输入配置名称');
    }

    return payload;
  }

  async function loadConfigs(nextSelectedId?: string) {
    setLoading(true);
    setError('');
    try {
      const items = await configApi.listConfigs();
      setConfigs(items);

      const nextId = nextSelectedId || selectedId || items[0]?.id || '';
      setSelectedId(nextId);

      const nextSelected = items.find((item) => item.id === nextId) || items[0];
      if (nextSelected) {
        fillForm(nextSelected);
      }
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '加载配置失败');
    } finally {
      setLoading(false);
    }
  }

  async function loadReleases(nextEnvironment = releaseEnvironment) {
    setReleaseLoading(true);
    setReleaseError('');
    try {
      const items = await configApi.listReleases(nextEnvironment || 'prod');
      setReleases(items);
      setGrayPercentages((current) => {
        const next = { ...current };
        for (const item of items) {
          if (!(item.id in next)) {
            next[item.id] = String(item.grayPercentage ?? 0);
          }
        }
        return next;
      });
    } catch (nextError) {
      setReleaseError(nextError instanceof Error ? nextError.message : '加载 release 失败');
    } finally {
      setReleaseLoading(false);
    }
  }

  function fillForm(config: ConfigItem) {
    setSelectedId(config.id);
    setName(config.name);
    setEnvironment(config.environment || 'prod');
    setManifestText(formatManifestJson(config.manifest || {}));
    setPublishResult(null);
    setMessage('');
    setError('');
  }

  function prepareDefaultConfig() {
    setSelectedId('');
    setName(`默认配置 ${new Date().toLocaleDateString('zh-CN')}`);
    setEnvironment('prod');
    setManifestText(formatManifestJson(DEFAULT_MANIFEST));
    setPublishResult(null);
    setMessage('已填入默认配置，保存后创建。');
    setError('');
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      const payload = buildPayload();

      const saved = selectedId
        ? await configApi.updateConfig(selectedId, payload)
        : await configApi.createConfig(payload);

      setMessage(selectedId ? '配置已保存。' : '配置已创建。');
      await loadConfigs(saved.id);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function publishConfig(configId: string, nextEnvironment: string) {
    const publishSummary = await configApi.publishConfig(configId);
    const activeSummary = await configApi.getActiveManifest(nextEnvironment || 'prod');
    setPublishResult({
      url: getActiveManifestUrl(nextEnvironment || 'prod'),
      publishSummary: summarize(publishSummary),
      activeSummary: summarize(activeSummary),
    });
  }

  async function handlePublish() {
    setSaving(true);
    setError('');
    setMessage('');
    setPublishResult(null);

    try {
      const payload = buildPayload();
      const saved = selectedId
        ? await configApi.updateConfig(selectedId, payload)
        : await configApi.createConfig(payload);
      await publishConfig(saved.id, saved.environment || payload.environment);
      setMessage(selectedId ? '配置已保存并发布为 active。' : '新配置已创建并发布为 active。');
      await loadConfigs(saved.id);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '发布失败');
    } finally {
      setSaving(false);
    }
  }

  async function handlePublishAsNew() {
    setSaving(true);
    setError('');
    setMessage('');
    setPublishResult(null);

    try {
      const payload = buildPayload();
      const created = await configApi.createConfig({
        ...payload,
        name: `${payload.name} - 新 active ${new Date().toLocaleString('zh-CN', { hour12: false })}`,
      });
      await publishConfig(created.id, created.environment || payload.environment);
      setMessage('已另存为新配置并发布为 active，旧 active 已保留为 draft。');
      await loadConfigs(created.id);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '发布失败');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selectedId) {
      setError('请先选择一个配置');
      return;
    }

    const confirmed = window.confirm('确认删除当前配置？');
    if (!confirmed) {
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      await configApi.deleteConfig(selectedId);
      setMessage('配置已删除。');
      setSelectedId('');
      setName('');
      setEnvironment('prod');
      setManifestText(formatManifestJson(DEFAULT_MANIFEST));
      await loadConfigs('');
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '删除失败');
    } finally {
      setSaving(false);
    }
  }

  async function handlePromoteRelease(release: ReleaseItem) {
    setReleaseSavingId(release.id);
    setReleaseMessage('');
    setReleaseError('');
    try {
      await configApi.promoteRelease(release.id);
      setReleaseMessage(`版本 ${release.version} 已发布为 active。`);
      await loadReleases();
    } catch (nextError) {
      setReleaseError(nextError instanceof Error ? nextError.message : '发布 release 失败');
    } finally {
      setReleaseSavingId('');
    }
  }

  async function handleSetGray(release: ReleaseItem) {
    const rawValue = grayPercentages[release.id] ?? '';
    const percentage = Number(rawValue);

    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      setReleaseError('灰度比例必须是 0 到 100 的数字');
      return;
    }

    setReleaseSavingId(release.id);
    setReleaseMessage('');
    setReleaseError('');
    try {
      await configApi.setReleaseGray(release.id, { percentage });
      setReleaseMessage(`版本 ${release.version} 灰度比例已设置为 ${percentage}%。`);
      await loadReleases();
    } catch (nextError) {
      setReleaseError(nextError instanceof Error ? nextError.message : '设置灰度失败');
    } finally {
      setReleaseSavingId('');
    }
  }

  async function handleRollbackRelease(release: ReleaseItem) {
    setReleaseSavingId(release.id);
    setReleaseMessage('');
    setReleaseError('');
    try {
      const targetVersion = rollbackTargets[release.id]?.trim();
      const reason = rollbackReasons[release.id]?.trim();
      await configApi.rollbackRelease(release.id, {
        ...(targetVersion ? { targetVersion } : {}),
        ...(reason ? { reason } : {}),
      });
      setReleaseMessage(`版本 ${release.version} 已提交回滚。`);
      await loadReleases();
    } catch (nextError) {
      setReleaseError(nextError instanceof Error ? nextError.message : '回滚失败');
    } finally {
      setReleaseSavingId('');
    }
  }

  useEffect(() => {
    void loadConfigs();
    void loadReleases('prod');
    // Initial load only; subsequent reloads are explicit user actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Meumall H5</p>
          <h1>配置发布后台</h1>
        </div>
        <div className="actions">
          <button type="button" className="secondary" onClick={() => void loadConfigs()} disabled={loading}>
            刷新配置
          </button>
          <button type="button" onClick={prepareDefaultConfig}>
            创建默认配置
          </button>
        </div>
      </header>

      <section className="release-console" aria-label="正式发版">
        <div className="section-head">
          <div>
            <p className="eyebrow">Release</p>
            <h2>正式发版</h2>
          </div>
          <div className="release-filters">
            <label>
              <span>environment</span>
              <input
                value={releaseEnvironment}
                onChange={(event) => setReleaseEnvironment(event.target.value)}
                placeholder="prod"
              />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => void loadReleases(releaseEnvironment)}
              disabled={releaseLoading}
            >
              刷新 release
            </button>
          </div>
        </div>

        {releaseMessage ? <p className="notice">{releaseMessage}</p> : null}
        {releaseError ? <p className="error">{releaseError}</p> : null}

        {releases.length === 0 ? (
          <p className="empty">{releaseLoading ? 'release 加载中。' : '暂无 release 候选版本。'}</p>
        ) : (
          <div className="release-table" role="table">
            <div className="release-row release-row-head" role="row">
              <span>版本</span>
              <span>状态</span>
              <span>灰度</span>
              <span>更新时间</span>
              <span>操作</span>
            </div>
            {releases.map((release) => {
              const canPromote = release.status === 'candidate' || release.status === 'draft';
              const canRollback = release.status === 'active' || release.status === 'candidate';
              const isSavingRelease = releaseSavingId === release.id;

              return (
                <div className="release-row" role="row" key={release.id}>
                  <div className="release-version">
                    <strong>{release.version}</strong>
                    <small>{release.environment || releaseEnvironment || 'prod'}</small>
                  </div>
                  <span className={`status-pill status-${release.status}`}>
                    {getReleaseStatusLabel(release.status)}
                  </span>
                  <label className="inline-field">
                    <span className="sr-only">灰度比例</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={grayPercentages[release.id] ?? ''}
                      onChange={(event) =>
                        setGrayPercentages((current) => ({
                          ...current,
                          [release.id]: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <span className="muted">{formatDate(release.updatedAt || release.createdAt)}</span>
                  <div className="release-actions">
                    <button
                      type="button"
                      className="success"
                      onClick={() => void handlePromoteRelease(release)}
                      disabled={!canPromote || isSavingRelease}
                    >
                      发布 active
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => void handleSetGray(release)}
                      disabled={isSavingRelease}
                    >
                      设置灰度
                    </button>
                    {canRollback ? (
                      <div className="rollback-controls">
                        <input
                          value={rollbackTargets[release.id] ?? ''}
                          onChange={(event) =>
                            setRollbackTargets((current) => ({
                              ...current,
                              [release.id]: event.target.value,
                            }))
                          }
                          placeholder="targetVersion 可选"
                        />
                        <input
                          value={rollbackReasons[release.id] ?? ''}
                          onChange={(event) =>
                            setRollbackReasons((current) => ({
                              ...current,
                              [release.id]: event.target.value,
                            }))
                          }
                          placeholder="reason 可选"
                        />
                        <button
                          type="button"
                          className="danger"
                          onClick={() => void handleRollbackRelease(release)}
                          disabled={isSavingRelease}
                        >
                          回滚
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="workspace">
        <aside className="config-list" aria-label="配置列表">
          <div className="list-head">
            <strong>全部配置</strong>
            <span>{loading ? '加载中' : `${configs.length} 条 / active ${activeConfigs.length}`}</span>
          </div>
          {configs.length === 0 ? (
            <p className="empty">暂无配置。可以先创建默认配置。</p>
          ) : (
            <ul>
              {configs.map((config) => (
                <li key={config.id}>
                  <button
                    type="button"
                    className={config.id === selectedId ? 'list-item active' : 'list-item'}
                    onClick={() => fillForm(config)}
                  >
                    <span className="item-main">
                      <strong>{config.name}</strong>
                      <small>{formatDate(config.updatedAt)}</small>
                    </span>
                    <span className="item-meta">
                      <em>{config.environment || '-'}</em>
                      <em className={config.status === 'active' ? 'status-active' : 'status-draft'}>
                        {config.status || '-'}
                      </em>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <form className="editor" onSubmit={(event) => void handleSave(event)}>
          <div className="editor-head">
            <div>
              <p className="eyebrow">当前配置</p>
              <h2>{selectedConfig ? selectedConfig.name : '新建配置'}</h2>
            </div>
            <div className="actions">
              <button type="submit" disabled={saving}>
                保存
              </button>
              <button type="button" className="success" onClick={() => void handlePublish()} disabled={saving}>
                保存并发布
              </button>
              <button type="button" className="success secondary-success" onClick={() => void handlePublishAsNew()} disabled={saving}>
                另存并发布新 active
              </button>
              <button type="button" className="danger" onClick={() => void handleDelete()} disabled={saving || !selectedId}>
                删除
              </button>
            </div>
          </div>

          {message ? <p className="notice">{message}</p> : null}
          {error ? <p className="error">{error}</p> : null}

          <div className="fields">
            <label>
              <span>name</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="配置名称" />
            </label>
            <label>
              <span>environment</span>
              <input
                value={environment}
                onChange={(event) => setEnvironment(event.target.value)}
                placeholder="prod"
              />
            </label>
            <label className="manifest-field">
              <span>manifest JSON</span>
              <textarea
                value={manifestText}
                onChange={(event) => setManifestText(event.target.value)}
                spellCheck={false}
              />
            </label>
          </div>

          {publishResult ? (
            <section className="publish-result" aria-label="发布结果">
              <div>
                <span>Active Manifest URL</span>
                <a href={publishResult.url} target="_blank" rel="noreferrer">
                  {publishResult.url}
                </a>
              </div>
              <label>
                <span>发布返回摘要</span>
                <pre>{publishResult.publishSummary}</pre>
              </label>
              <label>
                <span>当前 active manifest</span>
                <pre>{publishResult.activeSummary}</pre>
              </label>
            </section>
          ) : null}
        </form>
      </section>
    </main>
  );
}
