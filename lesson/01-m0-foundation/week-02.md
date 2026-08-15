# M0 第 2 周：数据层与业务骨架

## 本周目标与验收

- [ ] 目标：六张业务表设计定稿并落库；NestJS 模块骨架立起来；前端能显示后端状态
- [ ] 验收 1：`npx prisma studio` 能看到 seed 数据（测试用户 + 空间 + 成员关系）
- [ ] 验收 2：浏览器 localhost:5173 → 显示"后端健康：ok"
- [ ] 验收 3：能对着 ER 图讲清每张表的作用与关系（对着 docs/design/er.md 讲 5 分钟）

**任务安排**：工作日隔天 3h → 任务 2.1（数据建模）、2.2（Docker）；周末 6h → 任务 2.3。

---

## 任务 2.1 关系数据建模：六张业务表（工作日约 3h）

### 为什么
表设计是后端地基。**AI 会帮你写 schema，但只有你能发现"外键漏了、冗余错了"这类设计错误**——这就是"概念层必须自己懂"的第一课。

### 官方链接
- Postgres 官方 DDL 文档（表/约束/关系）：https://www.postgresql.org/docs/current/ddl.html
- 关系类型速览（可看任意教程）：https://www.postgresqltutorial.com/postgresql-tutorial/postgresql-relationships/

### 看哪部分
- Postgres DDL 文档只需要浏览「Table Basics」「Constraints」「Foreign Keys」三个小节，知道概念即可，不需要读全文
- 关系教程：搞懂 1-1 / 1-N / N-N 三种关系怎么建模

### 怎么学（先设计，后落库）
先把下面的设计**抄一遍并逐字段问自己"为什么"**，再画成 ER 图（用 mermaid，写进 `docs/design/er.md`）：

**六张业务表（+ 对话消息表，M5 要用，一次设计好）**：

```prisma
model User {
  id           String   @id @default(uuid())
  email        String   @unique
  passwordHash String   // 注意：不叫 password——M1 会存 bcrypt 哈希
  name         String?
  createdAt    DateTime @default(now())
}

model Space {
  id          String   @id @default(uuid())
  name        String
  description String?
  ownerId     String   // 创建者
  owner       User     @relation(fields: [ownerId], references: [id])
  createdAt   DateTime @default(now())
}

model Membership {
  id        String   @id @default(uuid())
  spaceId   String
  userId    String
  role      Role     @default(MEMBER) // enum: ADMIN | MEMBER
  space     Space    @relation(fields: [spaceId], references: [id])
  user      User     @relation(fields: [userId], references: [id])
  @@unique([spaceId, userId]) // 一个用户在一个空间只有一条成员记录
}

model Document {
  id         String       @id @default(uuid())
  spaceId    String
  title      String
  content    String       // Markdown 原文
  sourcePath String       // 原始文件名（用于展示）
  checksum   String       // 内容哈希：重复上传检测（M2 幂等用）
  status     DocStatus    @default(PENDING) // enum: PENDING|PROCESSING|INDEXED|FAILED
  space      Space        @relation(fields: [spaceId], references: [id])
  chunks     Chunk[]
  createdAt  DateTime     @default(now())
  updatedAt  DateTime     @updatedAt
}

model Chunk {
  id          String   @id @default(uuid())
  documentId  String
  spaceId     String   // 冗余：权限查询免 join（M3 检索隔离用）
  content     String
  headingPath String   // 标题路径，如 "安装指南/环境要求"
  position    Int      // 文档内顺序
  tokenCount  Int
  embedding   Unsupported("vector(1024)")? // pgvector 类型，Prisma 不管它（用 raw SQL 读写）
  document    Document @relation(fields: [documentId], references: [id])
  createdAt   DateTime @default(now())
}

model Conversation {
  id        String   @id @default(uuid())
  spaceId   String
  userId    String
  title     String
  space     Space    @relation(fields: [spaceId], references: [id])
  user      User     @relation(fields: [userId], references: [id])
  messages  Message[]
  createdAt DateTime @default(now())
}

model Message {
  id             String   @id @default(uuid())
  conversationId String
  role           MsgRole  // enum: USER | ASSISTANT
  content        String
  citations      Json?    // 引用溯源数据（M4）：[{chunkId, quote, reason}]
  conversation   Conversation @relation(fields: [conversationId], references: [id])
  createdAt      DateTime @default(now())
}
```

### 必答问题（写进笔记 docs/design/er.md）
1. **为什么 memberships 独立成表**，而不是 User 里加个 `spaceId` 数组？（答：多对多关系必须用中间表；且它携带角色字段）
2. **为什么 chunks 冗余 spaceId**？（答：M3 检索时按空间过滤，不用 join documents 表——多租户隔离和性能）
3. **为什么密码字段叫 passwordHash**？（答：永远不存明文密码，M1 存 bcrypt 哈希）
4. **为什么 Chunk.embedding 用 `Unsupported("vector(1024)")`**？（答：Prisma 不认识 pgvector 类型；读写走 `$queryRaw`/`$executeRaw`，M2 细讲）

### 验收
对着 `docs/design/er.md` 能把四张核心表（User/Space/Membership/Document）的关系讲清楚，能回答上面 4 个问题。

### 常见坑
- 字段名别用 SQL 关键字（user/order/group 等）
- 别图省事把"对话历史"塞进一个 JSON 列——messages 独立成表，M5 分页查询才不痛苦
- UUID 主键（`@default(uuid())`）比自增 ID 更适合多租户场景（不可枚举、可离线生成）

---

## 任务 2.2 Docker 基础（工作日约 1.5h）

### 为什么
部署全栈的答案就是 Docker。本周只学概念 + 用熟 4 条命令，第三周才写第一个 compose 文件。

### 官方链接
- Docker 概念入门：https://docs.docker.com/get-started/
- Compose 文件参考：https://docs.docker.com/compose/

### 看哪部分
- 概念页：镜像 vs 容器、volume、端口映射
- 不深究：Dockerfile 语法（week-03 再学）、网络模式、Swarm/K8s（**永远不学**）

### 怎么学（拿现成容器练手）
```bash
docker ps                 # 看所有运行中容器（pg-kb 应该在里面）
docker logs pg-kb         # 看 Postgres 启动日志
docker exec -it pg-kb psql -U kb -d kb   # 进数据库，敲两条 SQL：\dt 看表、SELECT 1;
docker volume ls          # 数据卷列表
```
然后做两个心智实验：
1. **删掉容器，数据还在吗？** —— 容器 `docker rm -f pg-kb` 删掉的是"运行实例"，数据卷还在；重新 `docker run`（挂同一个卷）数据就回来了。这就是 volume 的意义。
2. **`-p 5432:5432` 左右各是什么？** —— 左边=宿主机端口，右边=容器内端口。访问 localhost:5432 会转发到容器内的 5432。

### 写笔记 docs/learning/docker-basics.md
- 镜像 vs 容器（类比：安装包 vs 运行中的程序；类 vs 实例）
- 为什么数据必须挂 volume（容器是临时的）
- 端口映射格式 `宿主机:容器`
- 常用命令速查表：ps / logs / exec / rm / volume

### 验收
- 能解释"容器删了数据还在"的原理
- 能不看文档写出 `-p` 端口映射的含义

### 常见坑
- Docker Desktop 没启动 → docker 命令报错 "Cannot connect to the Docker daemon"，先启动 Docker Desktop
- `docker exec -it` 忘加 `-it` → psql 没有交互终端

---

## 任务 2.3（周末 6h）完整 schema + 模块骨架 + 前端接 API

### 为什么
把第 1 周的最小骨架长成"业务的形状"：表齐了、模块齐了、前后端通了。M1 开始就在这个骨架上加认证。

### 怎么做（命令级）

1. **把任务 2.1 的完整 schema 写进** `apps/server/prisma/schema.prisma`（enum 定义：`Role`、`DocStatus`、`MsgRole`）
2. **迁移（注意顺序！）**：
   ```bash
   cd apps/server
   npx prisma migrate dev --name init --create-only
   # 打开生成的 migration.sql，在文件最顶部加一行：
   #   CREATE EXTENSION IF NOT EXISTS vector;
   # 然后应用迁移：
   npx prisma migrate dev
   ```
   原理：Prisma 不认识 vector 类型，但迁移 SQL 可以包含任意 Postgres 语句——**这是"Prisma + pgvector"标准套路，记住它**
3. **seed 脚本**：`apps/server/prisma/seed.ts`：
   - 建 1 个测试用户（email: `admin@test.com`，密码字段先随便填，M1 才加密）
   - 建 1 个空间（owner 指向该用户）
   - 建 1 条成员关系（该用户为 ADMIN）
   - `package.json` 配置 `"prisma": { "seed": "tsx prisma/seed.ts" }`，运行 `npx prisma db seed`
4. **NestJS 模块骨架**：按业务划分创建模块，每个模块只放空壳（方法先 `return null`）：
   ```bash
   nest g module auth && nest g controller auth && nest g service auth
   nest g module spaces && nest g controller spaces && nest g service spaces
   nest g module documents && nest g controller documents && nest g service documents
   nest g module chunks && nest g controller chunks && nest g service chunks
   nest g module chat && nest g controller chat && nest g service chat
   ```
   注意：`nest g` 需要在 `apps/server` 目录下执行
5. **全局配置**：`apps/server/src/main.ts`：
   ```typescript
   app.enableCors();
   app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
   ```
   `whitelist: true` 表示自动剔除 DTO 之外的字段（安全习惯，M1 讲 DTO 时细说）
6. **前端接 API**：`apps/web/src/App.tsx` 用 `useState` + `useEffect` 拉 `/health` 展示（本周不引入请求库，M5 才上 TanStack Query）
7. **验证**：
   ```bash
   npx prisma studio    # 浏览器打开 http://localhost:5555 应看到 seed 数据
   pnpm dev:api         # 后端跑起来
   pnpm dev:web         # 前端跑起来
   ```

### 验收
- `prisma studio` 看到 3 条 seed 记录（用户/空间/成员）
- 浏览器 5173 显示"后端健康：ok"
- 提交 git，commit 信息清晰

### 常见坑
- **迁移顺序**：`--create-only` 生成 SQL 后必须先手动加 `CREATE EXTENSION` 再 `migrate dev`，否则 chunks 表迁移失败
- `Unsupported` 类型字段**不能**出现在 Prisma 普通查询的 select 里（只能用 raw SQL）——现在先记住，M2 细讲
- seed 重复执行会报唯一约束错误 → seed 里先 `deleteMany` 清空再插入（或 upsert）
- `nest g` 在错误目录执行 → 模块生成到根目录，先 `cd apps/server`

---

## 产出物清单（本周）

- [ ] `docs/design/er.md`（六张表 ER 图 + 4 个必答问题答案）
- [ ] `docs/learning/docker-basics.md`
- [ ] 完整 Prisma schema + init 迁移（含 CREATE EXTENSION vector）
- [ ] seed 脚本 + 数据
- [ ] NestJS 五个业务模块空壳 + ValidationPipe + CORS
- [ ] 前端显示后端健康状态

## 复盘问题（周日晚写进 docs/retro/w2.md）

1. 六张表里哪张表的关系还没讲顺？重新讲一遍试试
2. `--create-only` + 手动加扩展这个套路，理解了吗？为什么必须先 create-only？
3. Docker 的 volume 概念有没有用"删容器实验"验证过？
4. 下周要上线上环境了——VPS 上 Docker 还没装，本周有没有偷看 week-03 的步骤？
