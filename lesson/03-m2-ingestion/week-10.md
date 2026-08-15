# M2 第 10 周：pgvector 入库 + HNSW 索引（技术最密的一周）

## 本周目标与验收

- [ ] 目标：理解 pgvector 与 raw SQL、HNSW 图索引；chunks 用 `$executeRaw` 以 vector 字面量入库；HNSW 索引建成；完整管道跑通；最近邻查询验证
- [ ] 验收 1：上传 → 分片 → 嵌入 → 入库 → INDEXED 全链路跑通
- [ ] 验收 2：`psql \di` 或 `pg_indexes` 能看到 Chunk 上的 HNSW 索引
- [ ] 验收 3：`scripts/search.ts` 一条 `$queryRaw` 最近邻查询返回按相似度排序的结果（用某 chunk 自己的向量查，top1 是它自己，similarity ≈ 1）
- [ ] 验收 4：能讲清暴力扫描 vs HNSW、三个参数各管什么

**任务安排**：工作日隔天 3h → 任务 10.1、10.2；周末 6h → 任务 10.3。

---

## 任务 10.1 概念：pgvector、Unsupported 与 raw SQL（工作日约 1.5h）

### 为什么
schema 里 `embedding Unsupported("vector(1024)")`——Prisma 不认识 pgvector 类型，普通 API（`prisma.chunk.create` 带 embedding）**直接报错**。向量列只能走 raw SQL。这是 Prisma + pgvector 的标准套路（PLAN §1 决策 12，M0 的 migration 里已经加过 `CREATE EXTENSION vector`，本周把它用起来）。

### 官方链接
- pgvector README（vector 类型 + 操作符）：https://github.com/pgvector/pgvector
- Prisma raw 查询：https://www.prisma.io/docs/orm/prisma-client/queries/raw-database-access
- Prisma 迁移（--create-only 手工改 SQL）：https://www.prisma.io/docs/orm/prisma/migrate/understanding-prisma-migrate

### 看哪部分
- pgvector：只看 "vector" 类型、`<=>` 操作符表、INSERT 字面量格式
- Prisma：只看 `$queryRaw` / `$executeRaw` 两个 API 的用法（tagged template，参数自动转义防注入）

### 怎么学
1. **psql 手搓一遍**（亲手摸 vector 类型，本周最重要的动作）：
   ```bash
   docker exec -it pg-kb psql -U kb -d kb
   ```
   ```sql
   -- 建一张临时表
   CREATE TABLE tmp_vec (id int, v vector(3));
   -- 字面量格式：单引号包方括号数组 + ::vector
   INSERT INTO tmp_vec VALUES (1, '[0.1, 0.2, 0.3]'::vector);
   INSERT INTO tmp_vec VALUES (2, '[0.9, 0.1, 0.0]'::vector);
   -- 余弦距离 <=>（距离越小越相似）
   SELECT id, v <=> '[0.1, 0.2, 0.3]'::vector AS dist FROM tmp_vec ORDER BY dist;
   -- 相似度 = 1 - 距离
   SELECT id, 1 - (v <=> '[0.1, 0.2, 0.3]'::vector) AS sim FROM tmp_vec ORDER BY sim DESC;
   DROP TABLE tmp_vec;
   ```
2. **为什么 Prisma 管不了 vector**：Prisma 的类型系统里没有"向量"这种类型 → 模型字段标 `Unsupported("vector(1024)")` → Prisma 不生成对应 Client 属性 → 读写只能 raw SQL
3. **raw SQL 的防注入**：`$executeRaw` / `$queryRaw` 是 tagged template，`${value}` 会被作为参数（`$1`）转义——**永远不要字符串拼接 SQL**。vector 参数写成 `${'[0.1,0.2]'}::vector`（参数 + 类型转换）。
4. **表名大小写**：schema 没配 `@@map` 时，表名就是模型名 `"Chunk"`（带引号、区分大小写）——raw SQL 里写错就 "relation does not exist"。
5. 写进笔记 `docs/learning/pgvector-hnsw.md`。

### 验收
- 在 psql 里完成了上面的手搓实验
- 能解释"为什么 Unsupported 列只能 raw SQL"、"vector 字面量怎么写"、"为什么 `${value}` 是安全的"

### 常见坑
- 表名忘引号：`Chunk` 不带引号会被当成小写 `chunk`，报 relation 不存在
- 忘 `::vector`：参数是字符串，Postgres 不知道怎么和 vector 比较，报 operator 不存在
- 用 `$executeRawUnsafe` + 字符串拼接——完全没必要，还把自己暴露在注入风险里

---

## 任务 10.2 概念：暴力扫描 vs HNSW 图索引（工作日约 1.5h）

### 为什么
向量检索的性能问题。不懂索引，M3 混合检索在真实数据量上会慢到没法用；懂了，你才知道 `m`、`ef_construction` 这些参数在调什么。

### 官方链接
- pgvector README 的 HNSW 小节：https://github.com/pgvector/pgvector#hnsw
- （可选，看直觉部分）HNSW 原始论文：https://arxiv.org/abs/1603.09320
- （可选）图解 HNSW 的中文博客，搜 "HNSW 图解 分层 小世界"

### 看哪部分
- pgvector：只看 HNSW 的建索引语法和参数说明
- 论文/博客：只看"分层图"的直觉，不看数学

### 怎么学
1. **先算暴力扫描的账**：N 个分片，每个 1024 维向量 ≈ 1024 × 4 字节 = 4KB。10 万片 = 400MB，每次查询要算 10 万次余弦距离——毫秒级到百毫秒级，数据再大就是秒级。**每次问答都做一次全表扫描 = 不可扩展**。
2. **HNSW 的直觉**（分层小世界图）：
   - 类比"图书馆找书"：你不会从第一本逐本翻（暴力扫描），你先去"分类区"（高层，节点少）定位到"计算机类"，再逐层下钻到具体书架（低层，节点密集）
   - HNSW = 把向量组织成多层图：上层节点稀疏（长距离跳转），下层节点密集（精细搜索）。查询从顶层开始，贪心走向目标附近的节点，逐层下钻——**走过的节点数远小于 N**，复杂度 O(log N) 量级
   - 代价：构建索引要时间和内存（建索引时算距离、存图结构），但**查询端快几个数量级**——对"一次入库、无数次查询"的 RAG 是完美匹配
3. **三个参数各管什么**：
   - `m`：每个节点最多连几个邻居（默认 16）。越大图越"密"、精度越高，但内存和构建时间涨
   - `ef_construction`：构建时每步考察的候选数（默认 64）。越大图质量越好、构建越慢
   - `ef_search`：查询时考察的候选数（**不是建索引参数，是运行时设置**：`SET hnsw.ef_search = 100;`）。越大召回越准、查询越慢
4. **操作符类必须匹配**：我们用余弦 → 索引必须 `vector_cosine_ops`（对应距离 `<=>`）；配错操作符类（如 `l2_ops`）索引不生效，查询退化全扫或直接报错
5. **换 embedding 模型 = 重建索引**：维度变了（BGE-M3 是 1024，换个模型可能是 768/512/1536），旧索引全部失效（报 "different vector dimensions"）——必须：改 schema 维度 → 清空 embedding → 重新嵌入 → 删旧索引建新索引。**v1.0 把模型定死在 BGE-M3，就是不想踩这个坑**
6. **什么时候 HNSW 没优势**：几千行数据，暴力扫描也只要几毫秒，HNSW 的构建成本反而多余——"小圈子量级够用"的另一个注脚（PLAN §3 增量索引同理）
7. 补进笔记 `docs/learning/pgvector-hnsw.md`。

### 验收
- 能解释"为什么 HNSW 快"（分层图 + 贪心下钻，不逐条比较）
- 能说出 m / ef_construction / ef_search 各自影响什么、调大的代价是什么
- 能解释"为什么换 embedding 模型必须重建索引"

### 常见坑
- 操作符类不匹配（`l2_ops` 配 `<=>`）→ 查询不走索引
- 以为参数越大越好——ef_search 太大查询变慢，m 太大构建爆炸，要按数据量调
- 忘了 ef_search 是运行时参数——建索引配置里没有它，容易找不到

---

## 任务 10.3（周末 6h）raw SQL 入库 + HNSW + 管道串通 + 最近邻验证

### 为什么
本周把"上传 → 分片 → 嵌入 → 入库 → 索引 → 查询"全链路第一次完整跑通。这是 M2 的验收核心：**真实 MD 入库，最近邻查询可视化**。

### 怎么做（命令级）

1. **raw SQL 入库**（`ingestion/ingest.ts`）：把 week-09 的"只打印"换成真入库：
   ```typescript
   import { randomUUID } from "node:crypto";

   async function insertChunks(
     chunks: { headingPath: string; content: string; position: number; tokenCount: number; vectors: number[][] }[],
     documentId: string,
     spaceId: string,
   ) {
     // $executeRaw 是 tagged template：${value} 自动转义成参数，防注入
     for (const [i, c] of chunks.entries()) {
       const vecStr = "[" + c.vectors[i].join(",") + "]"; // 手拼成字符串，交给 ::vector 转换
       await prisma.$executeRaw`
         INSERT INTO "Chunk" ("id", "documentId", "spaceId", "content", "headingPath", "position", "tokenCount", "embedding", "createdAt")
         VALUES (${randomUUID()}, ${documentId}, ${spaceId}, ${c.content}, ${c.headingPath}, ${c.position}, ${c.tokenCount}, ${vecStr}::vector, NOW())
       `;
     }
   }
   ```
   关键点：
   - `embedding` 传**字符串** `'[0.1,0.2,...]'`，再 `::vector` 转成向量——这是 pgvector 的标准写法
   - `id` 用 `randomUUID()` 应用层生成（`$executeRaw` 不返回生成的 id）
   - 为什么不能 `prisma.chunk.create`：embedding 是 Unsupported 列，Client 里没有这个字段（10.1 的坑 2）
2. **半截数据清理（先删后插）**：`processDocument()` 里插入前先 `deleteMany` 旧分片（week-08 已做）；**插入中途失败时要清场**——简单策略，catch 里再 `deleteMany` 该文档的 chunks + 置 FAILED：
   ```typescript
   catch (err) {
     await prisma.chunk.deleteMany({ where: { documentId } }); // 清掉半截数据
     await prisma.document.update({
       where: { id: documentId },
       data: { status: "FAILED", errorMessage: (err as Error).message },
     });
   }
   ```
   （完整数据库事务留到更复杂场景；M2 的"先删后插 + 失败清场"够用）
3. **HNSW 索引迁移**（顺序很重要）：
   ```bash
   cd apps/server
   npx prisma migrate dev --name chunk-hnsw-index --create-only
   ```
   打开生成的 `migration.sql`，**追加**（不是替换）：
   ```sql
   CREATE INDEX "Chunk_embedding_idx" ON "Chunk" USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
   ```
   然后：
   ```bash
   npx prisma migrate dev
   ```
   为什么：
   - 迁移 SQL 可以包含任意 Postgres 语句（M0 已经用这个套路加过 `CREATE EXTENSION vector`）
   - **先入库再建索引**：索引建在有数据的表上，构建一次到位；空表建索引也行，但演示不出效果
   - 建索引前列要保证非 NULL：HNSW 允许 NULL 列，但查询 IS NULL 不走索引；我们的管道保证全部嵌入后才置 INDEXED，失败文档的分片已被清场，所以列里不会有 NULL
4. **最近邻验证**（`scripts/search.ts`）：
   ```typescript
   // 用法 1：拿某个 chunk 的 embedding 查它自己 → top1 应该就是它自己，similarity ≈ 1
   // 用法 2：把一句真实问题（如 "环境变量怎么配置"）嵌入成向量，再查
   const q = await embed(["环境变量怎么配置"]); // 复用 week-09 的 embed 函数
   const qStr = "[" + q[0].join(",") + "]";
   const rows = await prisma.$queryRaw`
     SELECT id, "headingPath", content,
            1 - (embedding <=> ${qStr}::vector) AS similarity
     FROM "Chunk"
     WHERE "spaceId" = ${spaceId}
     ORDER BY embedding <=> ${qStr}::vector
     LIMIT 5
   `;
   console.table(rows);
   ```
   验证两个事实：
   - 自查询：top1 是自己、similarity ≈ 1（接近 1 不是精确 1，浮点误差正常）
   - 语义查询：问"环境变量"能命中"环境要求"分片，而不是别的分片——**最近邻可视化 = M2 的验收画面**
5. **全链路重跑**：删除旧的测试文档（或直接重新上传），观察：PENDING → PROCESSING →（分片 → 嵌入 → 入库）→ INDEXED。记录各阶段耗时（为 M6 优化留数据）：
   ```typescript
   console.time("embed"); ... console.timeEnd("embed");
   ```
6. **故意制造一次失败**（验证状态机兜底）：临时把模型名改成不存在的（如 `BAAI/bge-m3-typo`）上传一篇 → 观察 FAILED + errorMessage 正确写入、chunks 无残留 → 改回来重新上传 → INDEXED。**失败路径必须真实验证过**。

### 验收
- 全链路跑通：一篇真实笔记 → INDEXED，`psql` 里 `Chunk` 行数 = 分片数，`embedding` 全部非空
- `pg_indexes` 或 `\di` 显示 `Chunk_embedding_idx`（hnsw, vector_cosine_ops）
- `pnpm tsx scripts/search.ts` 输出按相似度排序的 5 行，top1 合理
- 失败注入实验：FAILED + errorMessage 正常、无残留，重传后 INDEXED

### 常见坑
1. **INSERT 报 "expected 1024 dimensions, not 512"**：向量维度与 schema 不一致——检查模型名是不是 `BAAI/bge-m3`
2. **operator does not exist: vector <=> vector**：embedding 参数没 `::vector`，Postgres 收到的是字符串
3. **relation "Chunk" does not exist**：表名大小写——必须 `"Chunk"` 带引号
4. **索引没生效**：操作符类写错（`l2_ops`）配 `<=>` → 不匹配；用 `EXPLAIN ANALYZE` 看查询计划是不是走了索引
5. **半截数据残留**：插入中途失败，chunks 表留了一半——先删后插 + catch 清场必须成对
6. **浮点误差**：similarity 打印 0.99999999 而不是 1.0 是正常的，别当 bug
7. **LIMIT 太大**：HNSW 在大 LIMIT 下会退化成近似全扫——小圈子查询 LIMIT 5/10 足够

---

## 产出物清单（本周）

- [ ] `docs/learning/pgvector-hnsw.md`（手搓实验 + 暴力扫描账 + 三参数）
- [ ] `ingestion/ingest.ts`（$executeRaw 入库 + 失败清场）
- [ ] HNSW 索引迁移（chunk-hnsw-index）
- [ ] `scripts/search.ts`（最近邻查询）
- [ ] 全链路跑通 + 失败注入实验记录
- [ ] `docs/design/ingestion-pipeline.md` 定稿（完整管道图 + 状态机）

## 复盘问题（周日晚写进 docs/retro/w10.md）

1. 写出 vector 字面量 INSERT 的完整 SQL？为什么 embedding 参数必须 `::vector`？
2. m / ef_construction / ef_search 各影响什么？调大调小的代价？
3. 为什么"换 embedding 模型 = 改 schema + 清向量 + 重建索引"？哪一步漏了会出什么错？
4. 全链路哪一步最慢？耗时数据记下来了吗？（M6 优化要用）
