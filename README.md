# admin-meumall

Meumall H5 配置与正式发版操作台。用于维护 `server-meumall` 提供的配置 CRUD、保留原有 active manifest 发布 smoke 流程，并通过 release API 管理正式 H5 发版。

## 启动

```bash
pnpm install
pnpm dev
```

默认连接后端地址：

```text
http://127.0.0.1:4100
```

如需覆盖地址，在本项目环境变量中设置：

```bash
VITE_CONFIG_API_BASE_URL=http://127.0.0.1:4100 pnpm dev
```

## 脚本

- `pnpm dev`：启动 Vite 开发服务。
- `pnpm build`：TypeScript 检查并构建生产资源。
- `pnpm preview`：预览构建产物。
- `pnpm test`：运行 Vitest 单元测试。

## 页面能力

### 正式发版

- 按环境读取 release 列表，默认调用 `GET /api/releases?environment=prod`。
- 展示版本号、环境、状态、灰度比例和更新时间。
- 对 `candidate`、`draft` 版本调用 `POST /api/releases/{id}/promote` 发布为 active。
- 通过 `POST /api/releases/{id}/gray` 设置灰度比例，请求体为 `{ "percentage": number }`。
- 对 `active`、`candidate` 版本调用 `POST /api/releases/{id}/rollback` 回滚，可填写 `targetVersion` 和 `reason`。

### 配置编辑

- 查看配置列表：`name`、`environment`、`status`、`updatedAt`。
- 创建默认配置、编辑并保存 manifest JSON。
- 保存并发布当前配置为 active。
- 将当前表单内容另存为新配置并发布为 active，旧 active 会保留为 draft。
- 发布成功后展示 active manifest URL、发布接口返回摘要和当前 active manifest 摘要。

## Release API 契约

当前前端按以下后端契约调用。若后端尚未实现，可先用该契约联调：

```text
GET  /api/releases?environment=prod
POST /api/releases
POST /api/releases/{id}/promote
POST /api/releases/{id}/gray
POST /api/releases/{id}/rollback
```

`POST /api/releases/{id}/gray` 请求体：

```json
{
  "percentage": 25
}
```

`POST /api/releases/{id}/rollback` 请求体可为空，也可传：

```json
{
  "targetVersion": "2026.05.15-001",
  "reason": "smoke failed"
}
```
