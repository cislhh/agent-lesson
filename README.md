# Azo Missions Gantt

排期优先的团队项目管理平台。需求、设计与实施任务以
`openspec/changes/build-resource-planning-platform` 为正式真源。

## 本地运行

1. 安装 `.node-version` 指定的 Node.js 版本。
2. 使用 `corepack enable` 启用 `package.json#packageManager` 指定的 pnpm。
3. 复制 `.env.example` 为 `.env.local`，并填入本地或预览环境配置。
4. 执行 `pnpm install --frozen-lockfile`。
5. 执行 `pnpm dev`，访问 `http://localhost:3000`。

真实密钥、个人数据库地址与机器专用配置不得提交到仓库。
