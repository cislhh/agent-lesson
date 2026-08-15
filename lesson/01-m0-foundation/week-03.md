# M0 第 3 周：本地 Docker 化 + M0 验收

## 本周目标与验收

- [ ] 目标：本地全链路 Docker 化（api + db 用 docker compose 跑）；理解 nginx/HTTPS/certbot 概念（只学不部署）
- [ ] 验收 1：`docker compose ps` 两个服务 Up，`curl http://localhost:3000/health` 返回 `{"status":"ok"}`
- [ ] 验收 2：能讲清一次 HTTPS 请求的完整路径（浏览器 → DNS → 服务器 → nginx → 后端 → 数据库）
- [ ] 验收 3：本地全链路演示录屏 + M0 复盘写进 `docs/retro/`

**任务安排**：工作日隔天 3h → 任务 3.1（HTTPS/nginx 概念）；周末 6h → 任务 3.2（本地 Docker 化）。
**注**：线上部署（买服务器/备案/nginx/certbot 实操）已后置到第 20 周（PLAN 决策 9），操作手册见 `lesson/08-deployment-guide.md`。

---

## 任务 3.1 HTTPS 与 nginx 概念（工作日约 2h）

### 为什么
"上线"不只是把代码传上去：HTTPS 证书、反向代理、静态托管是每次部署都会碰的东西，也是远程交付的日常。本周先把概念学透，第 20 周部署时直接实操。

### 官方链接
- Let's Encrypt 工作原理（中文）：https://letsencrypt.org/zh-cn/how-it-works/
- certbot（选 Ubuntu + nginx 平台看步骤）：https://certbot.eff.org/
- nginx 新手指南：https://nginx.org/en/docs/beginners_guide.html

### 看哪部分
- Let's Encrypt：只看"证书是什么 + 为什么 90 天续期"的直觉解释，不深究加密数学
- certbot：知道 `certbot --nginx` 是"自动改 nginx 配置 + 签发证书"的一键命令即可
- nginx 新手指南：搞懂两个角色——**静态文件托管**（把 dist 目录吐给浏览器）和**反向代理**（把 /api 转发给后端进程）

### 写笔记 docs/learning/https-nginx-basics.md
- HTTPS = HTTP + TLS 加密；证书的作用是"证明你是你"（信任链）
- Let's Encrypt 免费证书 90 天有效，certbot 自动续期的机制（systemd timer）
- nginx 配置两大块：`server` 块（监听端口+域名）、`location` 块（路径规则）
- 反向代理 vs 正向代理：反向代理=替服务端挡在前面（用户只知道 nginx，不知道后端）
- 补充（衔接任务 1.1 的笔记）：国内服务器部署时，nginx/certbot 之外还要配置镜像加速（npm/Docker/GitHub）——为什么，第 20 周学怎么做

### 验收
- 能解释：为什么证书 90 天要续一次？certbot 怎么自动续？
- 能解释：浏览器请求 `kb.你的域名.com/api/health` 时，nginx 做了什么（静态目录没这个路径 → 转发给 3000 端口）

### 常见坑
- 先学概念再操作，别直接抄命令——部署出错时你才知道在查什么

---

## 任务 3.2（周末 6h）本地 Docker Compose 化：api + db 容器化跑通

### 为什么
部署已后置，但 **Docker Compose 是 M0 就该亲手摸的东西**——它是 M2-M6 每天都要用的开发基础设施（本地起 Postgres 用 docker run，M2 起要容器化跑服务）。本周在本地把 api + db 容器化，等于提前演练了部署流程的后半段（构建镜像、compose 编排、端口映射、卷挂载），第 20 周部署时只需要"换台服务器重复一遍 + 加 nginx/证书"。

### 官方链接
- Compose 文件参考：https://docs.docker.com/compose/
- Dockerfile 最佳实践：https://docs.docker.com/develop/develop-images/dockerfile_best-practices/
- （Docker 基础概念在 week-02 任务 2.2 已学，忘记先回去看）

### 怎么做（命令级，照顺序执行）

1. **写 `apps/server/Dockerfile`**（多阶段构建，AI 代写即可，但每个阶段要能讲清）：
   ```dockerfile
   # 阶段1：安装依赖并构建（node:22-alpine）
   # 阶段2：只拷贝构建产物 + node_modules，减小镜像
   ```
2. **写根目录 `docker-compose.yml`**：
   ```yaml
   services:
     api:
       build: ./apps/server
       ports: ["3000:3000"]
       environment:
         DATABASE_URL: postgresql://kb:kb123456@db:5432/kb
       depends_on: [db]
     db:
       image: pgvector/pgvector:pg16
       environment:
         POSTGRES_USER: kb
         POSTGRES_PASSWORD: kb123456
         POSTGRES_DB: kb
       volumes:
         - pgdata:/var/lib/postgresql/data
   volumes:
     pgdata:
   ```
   ⚠️ 数据库密码不要用弱密码进 git——把 `.env` 加进 `.gitignore`（AI 可以帮你做 env 注入，但你要能讲清"密码不该进 git"这个道理）
3. **启动并验证**：
   ```bash
   docker compose up -d --build
   docker compose ps          # api 和 db 都是 Up
   curl http://localhost:3000/health   # 返回 {"status":"ok"}
   ```
4. **动手理解 compose 三件事**（week-02 概念落地的实操版）：
   - `ports: ["3000:3000"]`：宿主机端口 → 容器端口（改左边端口验证一下）
   - `volumes: pgdata`：数据库数据在容器删除后还在（`docker compose down` 再 `up`，数据不丢；`down -v` 才会删卷）
   - `depends_on`：db 先启动再起 api
5. **本地模拟"发布流程"**：`pnpm build:web` 构建前端 → 起一个静态服务器（如 `npx serve apps/web/dist`）→ 浏览器访问 → 录屏
6. **写 M0 复盘** `docs/retro/m0.md`（学到了什么 / 卡在哪 / 下周目标 / 给 PLAN 的反馈）

### 验收
- `docker compose ps` 两个服务 Up，`curl localhost:3000/health` 返回 ok
- 能讲清 compose 里 services/ports/volumes/environment 每个字段在干什么
- 演示录屏：本地全链路（浏览器 → 前端 → API → Postgres）存 `docs/retro/m0-demo.mp4`

### 常见坑
- **本地 Docker 内存**：Docker Desktop 设置里给 4G+ 内存，否则 Postgres 可能 OOM
- **镜像拉取慢**：国内网络拉 pgvector 镜像可能很慢——提前配 Docker 镜像加速器（第 20 周部署手册第 3 节有完整配置，现在可以先配好）
- **端口冲突**：本地 5432 已被 week-01 的 `docker run pg-kb` 占用 → 改 compose 里 db 的映射端口（`"5433:5432"`）或先停掉旧容器
- **容器里连不上 db**：DATABASE_URL 的主机名要写 `db`（compose 服务名），不是 `localhost`——这是新手第一坑

---

## 产出物清单（本周）

- [ ] `docs/learning/https-nginx-basics.md`
- [ ] `docker-compose.yml` + `apps/server/Dockerfile`（本地跑通）
- [ ] `docs/retro/m0-demo.mp4`（本地全链路演示录屏）
- [ ] `docs/retro/m0.md`（M0 复盘）

## M0 复盘问题

1. compose 的 ports/volumes/depends_on 三个字段，哪个还没真正理解？用"改一个值看效果"验证它
2. 现在能完整讲出一次 HTTPS 请求的全路径了吗？（概念层面，不实操）
3. 任务 1.1 的部署概念笔记（备案/VPS/镜像加速）重读一遍，有没有当时没懂、现在懂了的地方？
4. M0 结束，你从"完全不懂后端"到"本地全链路 Docker 化"，最大的认知变化是什么？
5. 给下一阶段（M1 认证）列 1-2 个你担心的问题
