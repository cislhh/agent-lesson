# M6 第 22 周：部署生产化 —— Compose 加固 + nginx 取舍 + 配置管理（2026 年，第 22 周）

## 本周目标与验收

- [ ] 目标：把 M0 的"能跑版" docker-compose 升级成"生产版"（restart + healthcheck + 资源限制 + 非 root）；完成 nginx 容器化取舍分析；建立 `.env` 管理规范
- [ ] 验收 1：`docker compose up -d` 后 `docker ps` 显示 db/api 均为 `(healthy)`；`docker kill kb-api` 后 ~10 秒内自动恢复 `Up`
- [ ] 验收 2：`.env.example` 已提交 git；`git check-ignore .env` 输出 `.env` 路径（确实被忽略）
- [ ] 验收 3：能对空讲 3 分钟"为什么保持宿主机 nginx"（理由写进 `docs/design/deploy.md`）
- [ ] 验收 4（加分项）：GitHub Actions CI 全绿（lint + typecheck + build）

**任务安排**：工作日隔天 3h → 任务 22.1、22.2；周末 6h → 任务 22.3；时间有余做 22.4。

---

## 任务 22.1 Docker Compose 生产化五件套（工作日约 2 天，每天 1.5h）

### 为什么
M0-M5 的 compose 是"能跑就行"：api 依赖 db 靠 `sleep` 硬等、容器崩了没人管、内存不受限、root 运行。线上真实用户面前，这四件事都会出事：
- 容器崩了不重启 → 用户看到 502，直到你手动发现
- db 没就绪 api 就启动 → 连接失败，靠运气
- 内存泄漏把 2C4G 的 VPS 拖死 → 所有服务一起挂
- 容器 root 运行 → 一旦有漏洞，攻击者拿到的是宿主机 root 权限

### 官方链接（只看这些部分！）
- Docker Compose 规范（restart / healthcheck / deploy.resources / depends_on）：https://docs.docker.com/reference/compose-file/
- Healthcheck 参考：https://docs.docker.com/reference/compose-file/services/#healthcheck
- Dockerfile 最佳实践（非 root）：https://docs.docker.com/develop/develop-images/instructions/
- pgvector 镜像（M0 已用）：https://hub.docker.com/r/pgvector/pgvector

### 怎么学
1. **`restart: unless-stopped` vs `always` vs `on-failure`**：
   - `always`：任何退出都重启；注意 daemon 重启（VPS 重启）后，连之前被手动 `docker stop` 的容器也会重新拉起
   - `unless-stopped`：除了"用户手动 stop"以外都重启；daemon 重启后只拉起"本来在跑"的容器
   - `on-failure`：只在非零退出码时重启（适合"崩了才拉、正常退出不拉"的场景）
   - 两者差别的精髓在手动 stop 的语义：`unless-stopped` 尊重你的手动停止（我不会再拉起来），`always` 在 daemon 重启后会重新拉起（哪怕你之前 stop 过）。日常项目两者都常见，`unless-stopped` 是推荐默认
   - **测试理解**：`docker kill`（SIGKILL，异常退出）→ 会重启；`docker stop`（SIGTERM，优雅退出）→ `unless-stopped` 不重启
2. **healthcheck 是什么**：容器内周期性执行一条命令，退出码 0 = healthy。它解决"进程活着 ≠ 服务可用"（比如 db 进程在但还没就绪）。compose 里配合 `depends_on: condition: service_healthy`，让 api 等 db 真正就绪再启动——**替代 M0 时代的 `sleep 10` hack**（sleep 的问题是：启动快慢不确定，sleep 短了不够、长了浪费时间）
3. **资源限制**：`deploy.resources.limits.memory` 限制单容器内存上限，防"一个泄漏拖死整台机器"。注意：**`docker compose`（v2）支持 `deploy.resources.limits`**；老版 `docker-compose`（v1）只在 swarm 模式生效——坑
4. **非 root 运行**：容器默认 root；一旦容器内进程被攻破，就是宿主机 root。node 官方镜像自带 `node` 用户，Dockerfile 末尾 `USER node` 即可。**postgres 官方镜像不用改**——它内部已经以 `postgres` 用户运行（entrypoint 会自动降权）。验证：`docker exec kb-api whoami` 应输出 `node`

### 怎么做（项目内）
把 `docker-compose.yml` 升级为生产版（整体替换，注释是讲解）：

```yaml
# docker-compose.yml（生产版）
name: kb

services:
  db:
    image: pgvector/pgvector:pg16
    container_name: kb-db          # 固定名字：备份脚本依赖它，别让 compose 自动命名（kb-db-1 会随目录名变）
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - pgdata:/var/lib/postgresql/data   # 数据必须挂卷，容器重建不丢数据
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 10s
    deploy:
      resources:
        limits:
          memory: 1g

  api:
    build: ./apps/server
    container_name: kb-api
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy   # db healthy 后才启动 api
    environment:
      DATABASE_URL: ${DATABASE_URL}
      DEEPSEEK_API_KEY: ${DEEPSEEK_API_KEY}
      SILICONFLOW_API_KEY: ${SILICONFLOW_API_KEY}
      JWT_SECRET: ${JWT_SECRET}
      CORS_ORIGIN: ${CORS_ORIGIN}
      NODE_ENV: production
    ports:
      - "127.0.0.1:3000:3000"        # 只绑宿主机回环地址：公网访问全走宿主机 nginx，3000 不暴露公网
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 20s
    deploy:
      resources:
        limits:
          memory: 1g
    user: "node"                     # 非 root 运行（Dockerfile 里也要 USER node）

volumes:
  pgdata:
```

api 的 Dockerfile 末尾加（多阶段构建细节按你仓库调整，关键在最后两行）：

```dockerfile
# 单包示意；monorepo 的 workspace 依赖与 prisma generate 产物要一并 COPY 进最终镜像
FROM node:20-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

注意：`prisma generate` 必须在构建阶段执行（生成的 Client 在 node_modules 里），`build` 脚本里先 `prisma generate` 再 `nest build`。

### 验收
- `docker compose config` 无报错（验证变量替换与语法）
- `docker compose up -d --build` 后 `docker ps` 两容器 `STATUS` 列出现 `(healthy)`
- `docker inspect --format '{{.State.Health.Status}}' kb-db` 输出 `healthy`
- `docker kill kb-api` → 等 10 秒 → `docker ps` 显示 kb-api 自动 `Up`（restart 生效）
- `docker exec kb-api whoami` 输出 `node`（非 root）

### 常见坑
- **`condition: service_healthy` 不生效** → compose 版本太老，用 compose v2（`docker compose` 而非 `docker-compose`）；确认 `docker compose version` ≥ 2.x
- **`deploy.resources.limits` 不生效** → 同上，v1 只在 swarm 生效；生效后可用 `docker stats` 观察内存上限
- **`user: "node"` 后容器起不来** → 多半是应用要写文件（上传临时目录、日志文件）但没有写权限：把目标目录 `RUN mkdir -p /tmp/uploads && chown node:node /tmp/uploads`，或只读挂载
- **`docker kill` 后没自动重启** → 检查 `docker inspect kb-api` 的 `RestartCount` 与 `RestartPolicy`；注意是 `docker kill` 不是 `docker stop`（后者 `unless-stopped` 不重启——这是特性不是 bug）
- **`name: kb` 报版本不支持** → compose v2.20+ 才支持顶层 `name`，不需要就删掉这行

---

## 任务 22.2 nginx 容器化取舍 + .env 管理（工作日约 1.5 天）

### 为什么
M0 决策（PLAN §1 决策 9）说"M6 再评估 nginx 容器化"——本周就是评估时点。同时 `.env` 乱管理是生产事故的头号来源：密钥进 git、换机器找不到配置、改错环境变量。

### 官方链接
- nginx 官方镜像：https://hub.docker.com/_/nginx
- certbot 文档（宿主机方案参考）：https://eff-certbot.readthedocs.io/
- Docker Compose env 文件：https://docs.docker.com/compose/environment-variables/
- gitignore 文档：https://git-scm.com/docs/gitignore

### 怎么学（核心是"取舍分析"，不是"怎么容器化"）
**决策框架——当前阶段（1 个 API + 1 个静态站 + 2C4G VPS）保持宿主机 nginx 完全合理，理由：**

1. **证书链路最顺**：certbot `--nginx` 插件直接改宿主机 nginx 配置并 reload；容器化后证书目录 `/etc/letsencrypt` 要挂进容器、续期成功后还得 `docker exec nginx -s reload` 通知容器内进程——多两个出错点
2. **静态托管零开销**：前端产物是宿主机文件，nginx 直接读磁盘；容器化要多一层卷挂载
3. **省资源**：少一个常驻容器 ≈ 省 20-50MB 内存 + 少一个要更新的组件；2C4G 上每一 MB 都算数

**什么信号出现才值得容器化（触发条件，写进文档）：**
- 服务数 ≥ 2 个 Web 服务需要同一反代做路径路由 → compose 网络里用服务名做 service discovery 更顺
- 团队/多机协作，要求"一条 `docker compose up` 部署全部"的可复现性
- 需要 nginx 配置随代码版本化、多副本灰度
- 具体到本项目：**v1.1 若加 MCP Server / 第二个 Web 服务时重新评估**

**结论写入 `docs/design/deploy.md`**（本周建骨架，第 26 周补发布 checklist）。

**`.env` 管理规范（本周落地）：**
- 铁律：**`.env` 永不进 git**（`.gitignore` 加 `.env`）；仓库里只提交 **`.env.example`**（占位符版，别人 clone 后 `cp .env.example .env` 填真实值）
- 变更流程：改 `.env.example`（占位符）→ 文档说明变更 → SSH 到 VPS 改真实 `.env` → `docker compose up -d` 让新环境变量生效
- compose 里一律 `${VAR}` 引用，`.env` 文件放 compose 同目录，`docker compose` 自动读取
- 生成强密码：`openssl rand -base64 32`（JWT_SECRET 用它）；数据库密码至少 12 位
- **误提交过 `.env` 怎么办**：删文件 + 补 .gitignore 不够——**密钥已泄露，必须轮换**：改 POSTGRES_PASSWORD、重新生成 JWT_SECRET，并通知曾 clone 过仓库的人更新

### 怎么做（项目内）
1. 根目录新建 `.env.example`（占位符版）：
   ```
   # 复制为 .env 并填入真实值；.env 永不提交 git
   POSTGRES_USER=kb
   POSTGRES_PASSWORD=change_me_at_least_12_chars
   POSTGRES_DB=kb
   # 注意：compose 网络内 db 主机名是服务名 db；本地开发才是 localhost
   DATABASE_URL=postgresql://kb:change_me_at_least_12_chars@db:5432/kb
   DEEPSEEK_API_KEY=sk-xxx
   SILICONFLOW_API_KEY=sk-xxx
   JWT_SECRET=run_openssl_rand_base64_32
   CORS_ORIGIN=https://kb.你的域名.com
   ```
2. 确认 `.gitignore` 含 `.env`（若没有就加）；`git check-ignore .env` 验证
3. VPS 上确认真实 `.env` 存在且值正确（`cat .env` 检查、但别把输出贴到任何聊天工具里）
4. 新建 `docs/design/deploy.md`，写"架构决策 → nginx 容器化取舍"小节（上面 4 条理由 + 触发条件 + 结论：保持宿主机）
5. **顺手确认证书现状**（M6 验收项之一，很轻）：
   ```bash
   sudo systemctl status certbot.timer          # 应为 active (running)
   sudo systemctl list-timers | grep certbot    # 应看到 certbot.timer 及下次触发时间
   ```
   未启用则 `sudo systemctl enable --now certbot.timer`（第 26 周再跑 `renew --dry-run`，本周只确认状态）

### 验收
- `git status` 干净；`.env.example` 已提交；`git check-ignore .env` 有输出
- `docker compose up -d` 仍正常（环境变量从 .env 注入成功）
- `docs/design/deploy.md` 有 nginx 取舍小节
- `systemctl status certbot.timer` 为 active

### 常见坑
- **`.env` 里 DATABASE_URL 用了 `localhost`** → 容器内连不上（容器里没有宿主机 localhost 概念）；compose 网络里必须用服务名 `db`。本地开发用 localhost，两套值分开管理
- **改了 `.env` 不重启容器** → 环境变量只在容器创建时注入，`docker compose up -d`（不带 `--build`）即可让环境变量生效
- **把 `.env` 内容截图/贴聊天工具** → 等于泄密；密码管理用 `docker compose config | grep PASSWORD` 自查时也别外传
- **git 历史里已有 .env** → 单纯删除不干净；`git filter-repo` 清洗 + 轮换密钥（清洗只是减少暴露面，轮换才是止血）

---

## 任务 22.3（周末 6h）compose 生产化改造落地 + 全量验证

### 为什么
22.1/22.2 是"看懂 + 写好文件"，周末是把改造**真实部署到 VPS 并逐项验证**——"改完没验证 = 没改"。

### 怎么做（命令级）

1. **本地**：按 22.1 的模板改好 `docker-compose.yml` 和 Dockerfile；`docker compose config` 本地无报错
2. **提交**：`.env.example` + compose + Dockerfile + `docs/design/deploy.md` 一次 commit（`feat(ops): 生产化 compose 加固`）
3. **SSH 到 VPS**：
   ```bash
   cd /opt/kb          # 你的部署目录，按实际路径
   git pull
   # 确认 .env 还在（compose 改动不碰 .env）
   docker compose up -d --build
   docker ps           # 看 STATUS 列：Up ... (healthy)
   docker compose logs --tail=50 api   # 确认无启动报错
   ```
4. **逐项验证**（对着验收标准打勾）：
   ```bash
   docker inspect --format '{{.State.Health.Status}}' kb-db   # healthy
   docker kill kb-api && sleep 12 && docker ps                # kb-api 自动回到 Up
   docker exec kb-api whoami                                  # node
   docker stats --no-stream                                   # 看两个容器的内存上限
   ```
5. **线上回归**：浏览器走一遍 登录→上传→问答（M5 已熟），确认 nginx 反代没被影响
6. **可选（若还没做过）**：`sudo systemctl status certbot.timer`

### 验收
- 线上全部验证命令通过；浏览器回归无异常
- `git log` 有清晰提交

### 常见坑
- **`--build` 后 api 镜像没更新** → 确认 `build: ./apps/server` 路径正确、Dockerfile 有改动；`docker compose build --no-cache api` 强制重建排障
- **healthcheck 一直 `starting`** → 看 `docker inspect kb-api` 的 Health 日志找原因（多半是命令写错或端口不对）
- **线上回归发现功能坏了** → 回滚：`git checkout <上一commit>` + `docker compose up -d --build`；别在周末夜里 debug 太久，先回滚再排查

---

## 任务 22.4（加分，可选）GitHub Actions CI：lint + typecheck + build

### 为什么
"每次提交自动检查"是团队协作的基本盘；单人项目它防的是"自己把自己改坏"。PLAN 说代码可交 AI 写——CI 就是那个"AI 写坏了立刻知道"的哨兵。

### 怎么做（命令级）
1. 根 `package.json` 确认有跨包脚本（没有就加）：
   ```json
   "scripts": {
     "lint": "pnpm -r lint",
     "typecheck": "pnpm -r typecheck",
     "build": "pnpm -r build"
   }
   ```
   （各包 `apps/server`、`apps/web` 的 package.json 里要有对应的 lint/typecheck/build 脚本；server 的 build 前先 `prisma generate`）
2. 新建 `.github/workflows/ci.yml`：
   ```yaml
   name: CI
   on:
     push:
       branches: [main]
     pull_request:

   jobs:
     build:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
         - uses: pnpm/action-setup@v4
           with:
             version: 9
         - uses: actions/setup-node@v4
           with:
             node-version: 20
             cache: pnpm
         - run: pnpm install --frozen-lockfile
         - run: pnpm lint
         - run: pnpm typecheck
         - run: pnpm build
   ```
3. push 后到 GitHub → Actions 页看流水线全绿

### 验收
- CI 三条命令全绿；故意改坏一行类型再 push，CI 变红（验证哨兵有效）

### 常见坑
- **`prisma generate` 在 CI 里要连数据库吗** → 不需要，generate 只读 schema；但 `.env` 缺失可能告警，可在 build 前 `env DATABASE_URL="postgresql://x:x@localhost:5432/x" pnpm --filter server prisma generate`
- **`pnpm install --frozen-lockfile` 失败** → lockfile 过期，本地 `pnpm install` 更新后提交
- **`-r` 递归执行在某个包报错就全红** → 正常，这正是 CI 的价值；修好再 push

---

## 产出物清单（本周）

- [ ] `docker-compose.yml`（生产版：restart/healthcheck/资源限制/非 root/端口绑回环）
- [ ] api `Dockerfile` 末尾 `USER node` + 构建阶段 prisma generate
- [ ] `.env.example`（已提交）+ `.gitignore` 含 `.env`
- [ ] `docs/design/deploy.md`（nginx 容器化取舍决策小节）
- [ ] `docs/learning/compose-prod.md`（五件套笔记：restart 语义/healthcheck 原理/资源限制/非 root）
- [ ] `docs/learning/env-management.md`（.env 管理规范 + 误提交处理）
- [ ] （加分）`.github/workflows/ci.yml` + CI 全绿
- [ ] 线上验证记录（可写在 `docs/retro/w22.md` 里）

## 复盘问题（周日晚写进 docs/retro/w22.md）

1. 本周卡住最久的问题是什么？卡在哪个环节（概念/命令/环境）？
2. 讲给自己听：容器异常退出后，`restart: unless-stopped` 是怎么把它拉起来的？healthcheck 和 `depends_on: service_healthy` 是怎么配合的？
3. 如果有人问你"nginx 为什么不容器化"，你能 3 分钟讲清楚理由和触发条件吗？
4. 下周开始做安全——想想你的平台现在最容易被攻击的三个点分别是什么？
