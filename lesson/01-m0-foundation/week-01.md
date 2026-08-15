# M0 第 1 周：环境与最小骨架（2026-08 起）

## 本周目标与验收

- [ ] 目标：理解 VPS/备案/域名解析概念；理解 NestJS 与 Prisma 核心概念；本地 monorepo 骨架跑通
- [ ] 验收 1：`docs/learning/deploy-concepts.md` 笔记完成（能讲清备案与 VPS 概念）
- [ ] 验收 2：本地两个终端分别跑 `pnpm dev:api` / `pnpm dev:web`，浏览器 localhost:5173 看到后端健康状态

**任务安排**：工作日隔天 3h → 任务 1.1（概念）、1.2、1.3；周末 6h → 任务 1.4。
**注**：部署（买服务器/备案/上线）已后置到第 20 周（PLAN 决策 9 修订），M0 只学概念不部署。

---

## 任务 1.1 概念：VPS / ICP 备案 / 域名解析（工作日约 1.5h）

### 为什么
部署已后置到第 20 周（PLAN 决策 9 修订）——**M0 不买服务器**。但"部署是什么、备案是什么、为什么国内服务器必须备案而香港不用"这些概念现在就要懂：它们是理解整个部署决策的地基，也是你以后向别人讲这个项目、面试时必然被问的知识。

### 官方链接
- 阿里云轻量应用服务器（看套餐与价格）：https://www.aliyun.com/product/swas
- 腾讯云轻量应用服务器：https://cloud.tencent.com/product/lighthouse
- 阿里云 ICP 备案帮助：https://help.aliyun.com/zh/icp-filing/ （或腾讯云：https://cloud.tencent.com/document/product/243 ）
- Cloudflare DNS 概念：https://developers.cloudflare.com/dns/

### 看哪部分
- 轻量产品页：只看「套餐规格」和价格，知道 2C4G 大概多少钱/月
- 备案帮助：看「备案流程」和「备案材料」（个人备案要什么）；**不深究细节，知道流程和时长即可**
- Cloudflare DNS：看「DNS records」概念页，知道 A 记录是什么

### 怎么学
写笔记 `docs/learning/deploy-concepts.md`，必须能回答：
1. 什么是 VPS？为什么网站需要一个"7×24 小时在线、有固定公网 IP"的服务器？
2. 什么是 ICP 备案？为什么服务器放国内必须备案，香港/海外不用？
3. 域名、DNS、服务器三者是什么关系？（输入网址 → DNS 解析 → 找到服务器 IP → 服务器响应）
4. 备案为什么要求"域名实名 + 关闭 WHOIS 隐私"？
5. 国内服务器访问 GitHub/Docker Hub 为什么要用镜像加速？（先知道"有这回事"，配置方法第 20 周学）

### 验收
- 能向朋友解释清楚"为什么国内服务器要备案而香港不用"
- 能画出"浏览器输入网址 → 拿到网页"的完整路径
- 笔记写进 docs/learning/deploy-concepts.md

### 常见坑
- **别被促销页带偏去下单**——服务器第 20 周才买（PLAN 决策 9）
- 备案知识以云厂商官方帮助文档为准，网上"代办备案"中介广告别信
- 别把"域名注册商"和"DNS 服务商"搞混：你的域名在国外注册商买的，DNS 用的是 Cloudflare，这是两件事

### 部署操作在哪
实际购买服务器、ICP 备案、镜像加速、上线部署的完整操作手册在 **`lesson/08-deployment-guide.md`**（第 20 周使用）。本周只学概念。

---

## 任务 1.2 NestJS 核心概念（工作日约 2 天，每天 1.5h）

### 为什么
NestJS 是本项目后端框架，也是你要补的"后端方向"的第一课。M0 只需要地基概念——能跑起来、能讲清请求怎么流。

### 官方链接（只看这些部分！）
- 官方文档（英文）：https://docs.nestjs.com/
- 官方文档（中文镜像）：https://docs.nestjs.cn/
- 必看章节：
  - Introduction → First steps（怎么用 CLI 生成项目）
  - Overview → **Controllers**、**Providers**、**Modules**、**Dependency Injection**（这四篇是本周核心）
- **先不看的清单**（后面里程碑用到再回来）：Microservices、GraphQL、WebSockets、Cache、Serialization、Testing、OpenAPI、Security——**全部跳过**

### 怎么学
1. 安装 CLI 并生成一个练习项目：
   ```bash
   npm i -g @nestjs/cli
   nest new hello-nest --package-manager pnpm --strict
   cd hello-nest
   pnpm start:dev
   ```
2. 打开 http://localhost:3000 ，看到 "Hello World!" 即成功
3. 按官方文档 Controllers 章节，手写官方 cats 例子：一个 `CatsController`（GET/POST）+ 一个 `CatsService`，注册进 `CatsModule`，再用 curl 验证：
   ```bash
   curl http://localhost:3000/cats          # GET 列表
   curl -X POST http://localhost:3000/cats -H "Content-Type: application/json" -d '{"name":"Tom"}'
   ```
4. **边做边写笔记**：`docs/learning/nestjs-basics.md`，必须覆盖：
   - 请求生命周期：请求进来 → 路由匹配 Controller 方法 → 调 Service → 返回响应
   - 什么是 Provider（可被注入的类，如 Service）→ 为什么用依赖注入（解耦、可测试）
   - `@Module()` 的 `imports` / `controllers` / `providers` 各管什么
   - 装饰器：`@Controller`、`@Get`、`@Injectable`、`@Module` 各自的作用
5. 自测：合上文档，用 3 分钟把上面的问题讲给自己听（可以录音）

### 怎么做（项目内）
练习项目先放在 `/tmp/hello-nest`（不污染正式仓库）。正式骨架在任务 1.4 用同样方式生成。

### 验收
- 能画出请求从浏览器到响应的完整链路
- 能解释"为什么 NestJS 要用依赖注入"
- hello-nest 的 cats 接口用 curl 调通

### 常见坑
- 中文博客教程质量参差，**以官方文档为准**（中文镜像和英文内容一致）
- CLI 默认 npm，用 `--package-manager pnpm` 指定
- 端口 3000 被占：`PORT=3001 pnpm start:dev` 换端口

---

## 任务 1.3 Prisma 与本地 Postgres（工作日约 1.5 天）

### 为什么
数据层用 Prisma（你已有经验，语法零学习成本）。本周只验证"最小闭环"：本地起 Postgres → Prisma 连上 → 建表 → 增删改查。业务表下周再设计。

### 官方链接
- Prisma 入门（Getting Started）：https://www.prisma.io/docs/getting-started
- Prisma Schema 参考：https://www.prisma.io/docs/orm/reference/prisma-schema-reference
- pgvector 官方 Docker 镜像：https://hub.docker.com/r/pgvector/pgvector （**用它，自带 vector 扩展，省得后面装**）

### 怎么学
1. **本地起 Postgres（用 pgvector 镜像）**：
   ```bash
   docker run -d --name pg-kb \
     -e POSTGRES_USER=kb -e POSTGRES_PASSWORD=kb123456 -e POSTGRES_DB=kb \
     -p 5432:5432 \
     pgvector/pgvector:pg16
   ```
   说明：`-p 5432:5432` = 宿主机5432端口 → 容器5432端口（先记住，任务 2.2 会细讲）
2. **初始化 Prisma**：
   ```bash
   mkdir -p ~/playground/prisma-kb && cd ~/playground/prisma-kb
   pnpm init
   pnpm add prisma @prisma/client
   npx prisma init --datasource-provider postgresql
   ```
3. `.env` 里写：
   ```
   DATABASE_URL="postgresql://kb:kb123456@localhost:5432/kb"
   ```
4. `prisma/schema.prisma` 里建一个最小模型（本周只练手，不用业务表）：
   ```prisma
   model User {
     id    String @id @default(uuid())
     email String @unique
     name  String?
   }
   ```
5. 迁移并写脚本验证：
   ```bash
   npx prisma migrate dev --name init
   # 写一个 script.ts：用 PrismaClient 插入一条 User、查出来、打印
   npx tsx script.ts
   ```
6. **写笔记** `docs/learning/prisma-basics.md`：
   - ORM 是什么（对象关系映射：用代码对象代替手写 SQL）
   - `migrate dev` vs `db push` 的区别（dev 会生成可追溯的迁移历史；push 只同步结构不保留历史——**项目里永远用 migrate**）
   - PrismaClient 四句：`create` / `findUnique` / `update` / `delete`
   - `.env` 里 DATABASE_URL 的格式：`postgresql://用户:密码@主机:端口/库名`

### 验收
- `docker ps` 里 pg-kb 容器状态 Up
- `npx prisma migrate dev` 成功生成迁移文件
- script.ts 插入并查询成功，控制台打印出数据

### 常见坑
- 忘了 `prisma generate` → Client 报错，migrate dev 会自动执行，但手写脚本前确认
- DATABASE_URL 写错 → 连接超时，检查用户/密码/端口
- 5432 端口被占用（可能已有本地 Postgres）→ 换 `-p 5433:5432`，DATABASE_URL 同步改 5433
- 用 `pgvector/pgvector` 镜像而不是 `postgres` 官方镜像——后者没有 vector 扩展，M2 会卡住

---

## 任务 1.4（周末 6h）monorepo 骨架 + 本地全链路

### 为什么
一个仓库管理前端/后端/共享类型（pnpm workspace），是"一个人全栈交付"的标准形态，后面所有里程碑都在这个骨架上长。

### 官方链接
- pnpm workspace：https://pnpm.io/workspaces
- NestJS CLI：https://docs.nestjs.com/cli/overview
- Vite 指南：https://vite.dev/guide/
- React 19：https://react.dev/

### 怎么做（命令级）

1. **回到项目仓库**（`/Users/azo/Workspace/azo-projext-X`），先处理旧脚手架：
   ```bash
   # 旧仓库是 Next.js + Supabase 模板，与目标栈不一致。
   # 方案：保留 .git 历史，把旧模板文件清掉（或移到 archive/ 分支），按新结构重建。
   git checkout -b archive/nextjs-template   # 旧代码存档分支
   git checkout master                       # 回到主分支重建
   ```
2. **创建 workspace 配置**：根目录 `pnpm-workspace.yaml`：
   ```yaml
   packages:
     - "apps/*"
     - "packages/*"
   ```
3. **生成后端**（根目录执行）：
   ```bash
   pnpm dlx @nestjs/cli new apps/server --package-manager pnpm --strict
   ```
4. **生成前端**：
   ```bash
   pnpm create vite apps/web --template react-ts
   cd apps/web && pnpm install
   ```
   Vite 最新模板默认 React 19，验证 `package.json` 里 react 版本 ≥ 19。
5. **根 package.json 加脚本**：
   ```json
   {
     "scripts": {
       "dev:api": "pnpm --filter server start:dev",
       "dev:web": "pnpm --filter web dev",
       "build:web": "pnpm --filter web build"
     }
   }
   ```
6. **后端加健康检查**：`apps/server/src/app.controller.ts` 加：
   ```typescript
   @Get('health')
   health() {
     return { status: 'ok' };
   }
   ```
   验证：`curl http://localhost:3000/health` 返回 `{"status":"ok"}`
7. **前端接 API**：`apps/web/src/App.tsx` 里用 `useEffect` + `fetch` 调 `http://localhost:3000/health`，把结果显示在页面。**别忘了后端开 CORS**：`apps/server/src/main.ts` 里 `app.enableCors();`
8. **共享包**：`packages/shared/` 放一个共享类型（如 `HealthResponse`），两端引用（先放一个最小例子即可，别过度设计）
9. **提交**：每完成一步一个 commit，信息用中文或 conventional 格式（如 `feat: 健康检查接口`）

### 验收
- 两个终端分别跑 `pnpm dev:api` / `pnpm dev:web`
- 浏览器 localhost:5173 显示"后端健康：ok"
- `git log` 有清晰的分步提交记录

### 常见坑
- workspace 依赖提升：`apps/server/node_modules` 可能没有全部依赖，用 `pnpm add` 统一在包目录装
- Vite 默认端口 5173，被占用会自动 +1（看终端提示）
- 忘开 CORS → 浏览器控制台报跨域错误，页面拿不到数据
- Node 版本：根目录写 `.node-version` 文件（内容 `20`），换电脑不踩版本坑

---

## 产出物清单（本周）

- [ ] `docs/learning/nestjs-basics.md`
- [ ] `docs/learning/prisma-basics.md`
- [ ] monorepo 骨架（apps/server + apps/web + packages/shared），已提交 git
- [ ] 本地全链路演示录屏（可选，简短 30 秒即可）：`docs/retro/w1-demo.mp4`

## 复盘问题（周日晚写进 docs/retro/w1.md）

1. 今天/本周卡住最久的问题是什么？卡在哪个环节（概念不懂 / 命令不会 / 环境问题）？
2. 讲给自己听：请求是怎么从浏览器流到数据库的？
3. VPS、DNS、安全组这三件事，哪件还是模糊的？
4. 下周任务 2.1 需要画 ER 图——本周有没有顺手收集真实业务文档样本？
