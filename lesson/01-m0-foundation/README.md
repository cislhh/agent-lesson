# M0 地基（第 1-3 周）—— 本地全栈骨架 + 部署概念

> **2026-08-15 修订**：部署已后置（PLAN 决策 9）——M0 不再买服务器/上线，验收全部改为本地。线上部署在第 20 周执行（手册：`lesson/08-deployment-guide.md`）。

## 本阶段目标

做完 M0，你将得到：
1. **一个 pnpm monorepo**：`apps/server`（NestJS）+ `apps/web`（Vite + React19）+ `packages/shared`
2. **本地全链路跑通**：浏览器 → 前端 → API → Postgres(pgvector)
3. **本地 Docker 化**：api + db 用 docker compose 跑通（部署流程的预演）
4. **部署概念地基**：VPS、ICP 备案、域名解析、nginx、HTTPS/certbot 原理（只学概念，第 20 周实操）

你将学会（每个都能讲清楚）：NestJS 模块/控制器/服务/依赖注入、Prisma schema/迁移/Client、Docker 镜像/容器/volume/compose、nginx 反向代理与静态托管、Let's Encrypt 证书机制、备案与部署的基本逻辑。

## 时长与预算

3 周 × 13.5h ≈ **40h**。工作日碎片时间做概念任务（1.1/1.2/1.3、2.1/2.2、3.1），周末做开发任务（1.4、2.3、3.2）。

## 验收标准（M0 结束必须能演示）

- [ ] 本地 `pnpm dev:api` + `pnpm dev:web` 同时跑，浏览器 localhost:5173 显示后端健康状态
- [ ] `docker compose ps` 两个服务 Up，`curl localhost:3000/health` 返回 `{"status":"ok"}`
- [ ] 能讲清：备案是什么、为什么国内服务器必须备案、域名/DNS/服务器三者关系（docs/learning/deploy-concepts.md）
- [ ] 录屏存 `docs/retro/m0-demo.mp4`（本地全链路），M0 复盘写进 `docs/retro/m0.md`

## 学习点清单（概念任务，验收 = 能讲清楚）

| 概念 | 验收问题 |
|------|----------|
| 部署概念 | 什么是 VPS？ICP 备案是什么、为什么国内必须备、香港不用？域名/DNS/服务器关系？ |
| NestJS 基础 | 请求进来怎么流过 controller → service？Provider 是什么？@Module 的 imports/controllers/providers 各管什么？为什么用依赖注入？ |
| Prisma 基础 | ORM 是什么？migrate dev 和 db push 的区别？PrismaClient 增删改查怎么用？ |
| Docker 基础 | 镜像 vs 容器？为什么数据要挂 volume？`-p 5432:5432` 左右各代表什么？compose 的 services/ports/volumes 各是什么？ |
| 数据建模 | 六张表各存什么？为什么 memberships 独立成表？为什么 chunks 冗余 spaceId？ |
| nginx + HTTPS | nginx 怎么同时做"静态托管"和"反向代理"？certbot 为什么 90 天要续一次？怎么自动续？ |

## 每周概览

| 周 | 主题 | 主要产出 | 文档 |
|----|------|----------|------|
| 1 | 环境与最小骨架 | 部署概念笔记（VPS/备案/DNS）、NestJS/Prisma 概念、monorepo 本地跑通 | week-01.md |
| 2 | 数据层与业务骨架 | 六表 ER 设计、Prisma 迁移 + seed、NestJS 模块空壳、前端接 API | week-02.md |
| 3 | 本地 Docker 化 + 验收 | docker compose 跑通 api+db、nginx/HTTPS 概念笔记、本地演示录屏 | week-03.md |

## 产出物清单

- `docs/learning/deploy-concepts.md`、`nestjs-basics.md`、`prisma-basics.md`、`docker-basics.md`、`https-nginx-basics.md`
- `docs/design/er.md`（六表 ER 图，mermaid）
- 代码：monorepo 骨架（apps/server + apps/web + packages/shared）+ docker-compose.yml + Dockerfile
- `docs/retro/m0-demo.mp4` + `docs/retro/m0.md`

## 常见总坑（先看再开工）

1. **别在 M0 买服务器**：部署后置（决策 9），购买/备案/上线在第 20 周；促销页再诱人也先忍住
2. **Node 版本不一致**：用 `.node-version` 固定 20+，否则 Prisma/NestJS 行为诡异
3. **忘开 CORS**：前端 5173 调后端 3000 会跨域报错，NestJS `enableCors()` 记得配
4. **本地 Docker 内存**：Docker Desktop 给 4G+ 内存，否则 Postgres OOM
5. **容器连不上 db**：DATABASE_URL 主机名写 compose 服务名（`db`），不是 `localhost`——新手第一坑
