# M3 第 13 周：向量检索 + 两路对比（向量路通）

## 本周目标与验收

- [ ] 目标：衔接 M2 的 embedding + HNSW 索引，跑通 `ORDER BY embedding <=> $1::vector` 向量检索；SearchService 雏形同时提供关键词/向量两路；建立 bad case 记录表
- [ ] 验收 1：`curl 'http://localhost:3000/api/search/vector?query=…&spaceId=…'` 返回按余弦相似度排序的 chunks
- [ ] 验收 2：`curl 'http://localhost:3000/api/search/compare?query=…&spaceId=…'` 同时返回 `{ keyword: [...], vector: [...] }`，肉眼能看出两路结果差异
- [ ] 验收 3：能讲清 `<=>` 算子与余弦相似度的关系、`ef_search` 是什么、`spaceId` 冗余列在检索里的作用

**任务安排**：工作日隔天 3h → 任务 13.1、13.2、13.3；周末 6h → 任务 13.4。

> 前置：M2 已完成——chunks 表有 `embedding Unsupported("vector(1024)")` 列 + HNSW 索引（`USING hnsw (embedding vector_cosine_ops)`，建索引参数以你 M2 为准）。查询侧需要 query 的 embedding，复用 M2 的 EmbeddingService（硅基流动 BGE-M3）。

---

## 任务 13.1 概念：向量相似度与 pgvector 算子（工作日约 1.5h）

### 为什么
M2 你建了索引、入了向量，但没学过"怎么查"。向量检索的第一步是搞懂三个距离算子，尤其是 `<=>`（余弦距离）——它直接决定查询 SQL 长什么样、结果怎么解读。

### 官方链接（只看这些部分）
- pgvector README（**Operators 一节**）：https://github.com/pgvector/pgvector
- 余弦相似度概念（可看任意教程）：https://en.wikipedia.org/wiki/Cosine_similarity

### 怎么学
1. **pgvector 三个距离算子**（写进笔记 `docs/learning/vector-search.md`）：
   - `<=>` **余弦距离**（cosine distance）——**本项目用这个**。余弦距离 = 1 − 余弦相似度。相似度范围 [-1, 1]，距离范围 [0, 2]。两个向量方向越一致，距离越接近 0。
   - `<->` L2 距离（欧氏距离）：看"绝对值远近"，对向量长度敏感。
   - `<#>` 负内积（negative inner product）：最便宜，但对向量长度敏感，通常配归一化用。
   - **为什么 BGE-M3 用余弦**：embedding 的方向携带语义，长度大多是"激活强度"噪声；余弦只看方向，最稳。这也决定了 M2 建索引用 `vector_cosine_ops`。
2. **similarity 与 distance 的关系**（面试常考）：
   ```
   similarity = 1 - distance            // <=> 时
   ORDER BY embedding <=> $1::vector    // 距离升序 = 相似度降序
   ```
   想展示"相似度"，SQL 里写 `1 - (embedding <=> $1::vector) AS similarity`。
3. **为什么查询要 LIMIT 30 而不是全量排序**：向量检索的产出不是"给用户看所有"，而是**给下游（RRF/rerank）一批候选**。全库排序既慢又没必要——召回 top-N 是标准姿势。30 这个数是经验值：够 RRF 融合、够 rerank 吃，又不会太贵。

### 验收
- 能写出并解释：`SELECT 1 - (embedding <=> $1::vector) FROM ... ORDER BY embedding <=> $1::vector LIMIT 30`
- 能回答：为什么 BGE-M3 场景选余弦距离？为什么检索只取 top-30？

### 常见坑
- 把距离当相似度直接用 → 排序反了或展示分数为负数。牢记 `1 - distance`。
- 向量维度不匹配：`$1::vector` 必须是 1024 维，少了/多了会报 `different vector dimensions`。
- 索引类型与算子不匹配：`vector_cosine_ops` 配 `<=>` 才对；用 `vector_l2_ops` 建的索引配 `<=>` 走不了索引（M2 建的时候已经选对，这里只是别改错）。

---

## 任务 13.2 概念：HNSW 查询参数 ef_search（工作日约 1.5h）

### 为什么
M2 建了 HNSW 索引，但"建索引"和"查索引"各有各的旋钮。面试和调优都爱问 ef_search：它是查询侧召回率与延迟的调节杆。

### 官方链接（只看这些部分）
- pgvector HNSW 文档：https://github.com/pgvector/pgvector#hnsw （看 ef_construction / ef_search / m 参数说明）
- ANN（近似最近邻）背景（可选）：https://en.wikipedia.org/wiki/Nearest_neighbor_search#Approximate_nearest_neighbor

### 怎么学（写进笔记 `docs/learning/hnsw-params.md`）
1. **两个 ef 各管什么**：
   - `ef_construction`：**建索引时**的搜索广度（M2 已定，常见 64/100）。越大索引质量越高、建索引越慢、索引越大。**建完就定了，查询改它没用**。
   - `ef_search`：**查询时**的搜索广度（默认 40）。越大召回越全、越慢；越小越快、可能漏掉真近邻。是查询侧唯一的"质量旋钮"。
2. **HNSW 是 ANN（近似）**：它不保证返回全局最优，而是"足够好"的近邻——换来的是一千万条数据也能毫秒级响应。数据量小（你当前几百个 chunk）时近似和精确几乎无差别，**但概念必须懂**，因为数据量上来后这就是性能分水岭。
3. **怎么设置**：
   ```sql
   SET hnsw.ef_search = 100;   -- 会话级 GUC，本连接内生效
   ```
   也可以在连接串/连接池初始化时设置（每个连接都要设，或查询前 `SET LOCAL`）。NestJS 里用 Prisma 的 `$executeRaw` 执行一次 `SET hnsw.ef_search = 100` 只对那个连接生效——**先记住这个特性**，week-15.3 服务化时会处理。
4. 实验（可选）：数据量小，把 ef_search 设成 1/40/200 各查一次，观察结果是否变化——大概率没变化，这正好证明"数据小，近似≈精确"，讲得出来就行。

### 验收
- 能回答：ef_construction 和 ef_search 分别在什么时候生效？各自调大调小的代价？
- 能回答：HNSW 为什么是"近似"检索？当前数据量下为什么看不出差别？

### 常见坑
- 忘了设置 ef_search → 一直用默认 40（不是错，但调优时得知道它在用默认值）。
- 以为 ef_construction 是查询参数 → 调了没用。
- 在事务/连接池里设置 GUC 的生效范围搞混 → 明确"连接级"，服务化时用连接级配置或查询内 `SET LOCAL`。

---

## 任务 13.3 动手：验证向量检索链路（工作日约 1.5h）

### 为什么
把概念落到 SQL：query → 复用 M2 EmbeddingService 出向量 → `<=>` 查询 → 按 spaceId 过滤。这步打通后，13.4 才能做两路对比。

### 怎么做（命令级）
1. **先确认 M2 的 EmbeddingService 接口**：找到你 M2 的 embedding 模块（如 `apps/server/src/embedding/embedding.service.ts`），确认它有个方法 `embed(text: string): Promise<number[]>`（或 `{ embedding: number[] }`），方法名以你实际为准。
2. **在 SearchService 加 vectorSearch**（沿用 week-12 的 `search.service.ts`）：

```typescript
export interface VectorHit {
  chunkId: string;
  documentId: string;
  headingPath: string;
  content: string;
  similarity: number; // 1 - cosine distance，越大越相关
}

// 注入你的 EmbeddingService（路径/依赖以你 M2 实现为准）
async vectorSearch(query: string, spaceId: string, limit = 30): Promise<VectorHit[]> {
  const { embedding } = await this.embeddingService.embed(query); // 复用 M2
  const vec = `[${embedding.join(',')}]`; // 拼成 pgvector 字面量
  return this.prisma.$queryRaw<VectorHit[]>`
    SELECT
      "id"            AS "chunkId",
      "documentId",
      "headingPath",
      "content",
      1 - ("embedding" <=> ${vec}::vector) AS similarity
    FROM "Chunk"
    WHERE "spaceId" = ${spaceId}
    ORDER BY "embedding" <=> ${vec}::vector
    LIMIT ${limit}
  `;
}
```

3. **控制器加 `GET /api/search/vector`**：
```typescript
@Get('vector')
vector(@Query('query') query: string, @Query('spaceId') spaceId: string) {
  return this.search.vectorSearch(query, spaceId);
}
```
4. **验证**：
   ```bash
   pnpm dev:api
   curl 'http://localhost:3000/api/search/vector?query=什么是向量数据库&spaceId=<spaceId>'
   ```
   对比 week-12 的关键词结果：同一个 query，向量路应该能把"语义相近但用词不同"的 chunk 也捞出来（比如 query 说"向量数据库"，库里写"pgvector 存储"）。

### 验收
- curl 向量检索返回按 similarity 降序的 chunks
- 能解释：`spaceId` 冗余列在这里的作用——**不用 join documents 表就能按空间过滤**（M0 week-02 必答问题 2 的兑现）
- 能解释：为什么 query 也要先过 embedding 模型（query 和 chunk 必须在同一向量空间才能比）

### 常见坑
- **query embedding 每次查询都调硅基流动 API**：有延迟（~100ms 级）和费用。开发期先接受，week-15 可加简单缓存（Map<query, embedding>）。
- `$queryRaw` 传 `number[]` 会序列化失败 → 必须手工拼 `[1.1,2.2,...]::vector` 字符串。
- 忘了 `::vector` 类型转换 → Postgres 报 `operator does not exist: vector <=> unknown`。
- 结果为空：先确认 spaceId 对、embedding 是 1024 维、表里确实有数据（`SELECT count(*) FROM "Chunk"`）。

---

## 任务 13.4（周末 6h）SearchService 雏形 + 两路对比 + bad case 表

### 为什么
两条路都通了，但它们是"各自为政"。这周末做两件事：① 把两路结果统一成同一个候选结构（RRF 才能融合）；② 建一个**对比调试入口** + **bad case 记录表**——没有对比和记录，下周的 RRF/rerank 就是黑盒。

### 怎么做（命令级）

**第 1 步：统一候选结构**

`apps/server/src/search/search.types.ts`：

```typescript
export type SearchSource = 'keyword' | 'vector' | 'rrf' | 'rerank';

export interface SearchCandidate {
  chunkId: string;
  documentId: string;
  headingPath: string;
  content: string;
  score: number;      // 各自路的原始分数（keyword=ts_rank_cd，vector=similarity）
  source: SearchSource;
}
```

改造 week-12/13.3 的两个方法，都返回 `SearchCandidate[]`（keyword 的 `score` = ts_rank_cd，vector 的 `score` = similarity，字段名统一成 `score`）。**注意：两路 score 含义不同，只用于展示，不用于跨路比较**（week-14 讲为什么）。

**第 2 步：对比接口 `GET /api/search/compare`**

```typescript
@Get('compare')
compare(@Query('query') query: string, @Query('spaceId') spaceId: string) {
  return this.search.compare(query, spaceId);
}
```

```typescript
// SearchService
async compare(query: string, spaceId: string) {
  const [keyword, vector] = await Promise.all([
    this.keywordSearch(query, spaceId, 30),
    this.vectorSearch(query, spaceId, 30),
  ]);
  return { query, keyword, vector };
}
```

**第 3 步：bad case 表**

创建 `docs/retro/search-eval.md`，先写模板 + 2~3 条本周观察：

```markdown
# 检索 bad case 记录表（M3 起持续维护）

> 规则：每条坏例子都要记；先记现象，根因可以后补（标"待验证"）。用真实业务问题测，禁用"测试测试"。

| 日期 | Query | 期望结果 | 关键词路 | 向量路 | 问题类型 | 根因猜测 | 验证状态 |
|------|-------|----------|----------|--------|----------|----------|----------|
| yyyy-mm-dd | 向量数据库 | 应该出现 pgvector 那篇 | 命中 | 未命中 | 向量路漏召回 | 分片把关键词切碎了？query 分词不同？ | 待验证 |
```

问题类型参考：漏召回（recall）/ 排序错（precision）/ 跨文档混淆 / 分词错误。

**第 4 步：用真实业务 query 对比两路**

拿 3~5 个"你真的会问的问题"（从 docs/ 你的学习笔记、业务文档里挑），逐个跑 `compare`，观察：
- 关键词路擅长：专有名词、精确术语（"pgvector"、"HNSW"）——因为分词后 token 精确匹配
- 向量路擅长：语义改写（"怎么给文档建索引" ↔ "索引构建流程"）——因为同义句向量近
- 把差异和 bad case 记进 `docs/retro/search-eval.md`

### 验收
- `compare` 接口返回 `{ query, keyword: [...30], vector: [...30] }`
- `docs/retro/search-eval.md` 有模板 + ≥3 条真实记录（含根因猜测）
- 能举出一个"关键词命中但向量漏了"和"向量命中但关键词漏了"的真实例子——这是下周 RRF 的动机
- 已提交 git

### 常见坑
- 两路结果**不要**在界面/笔记里直接比 score 大小——量纲不同（0~1 稠密 vs 0~2 距离换算），这是 week-14 的核心动机，先忍住。
- 对比 query 太少 → 看不出规律。至少 5 个，覆盖：术语型、口语型、含错别字型、英文混排型。
- bad case 表只记现象不记根因 → 下下周调参时毫无用处。先写"猜测"，标"待验证"。
- `Promise.all` 两路并行：keyword 快、vector 慢（embedding API），接口延迟 ≈ vector 路延迟，正常。

---

## 产出物清单（本周）

- [ ] `docs/learning/vector-search.md`（三个算子 + similarity/distance）
- [ ] `docs/learning/hnsw-params.md`（ef_construction vs ef_search + ANN）
- [ ] `vectorSearch` + `GET /api/search/vector`（复用 M2 EmbeddingService）
- [ ] `SearchCandidate` 统一结构（keyword/vector 都返回它）
- [ ] `GET /api/search/compare` 两路对比接口
- [ ] `docs/retro/search-eval.md`（模板 + ≥3 条真实 bad case）
- [ ] 至少 5 个真实业务 query 的两路对比观察记录（可写在 search-eval.md 或 w13 复盘里）
- [ ] 已提交 git

## 复盘问题（周日晚写进 docs/retro/w13.md）

1. 举一个真实例子：同一个 query，关键词路和向量路结果差异最大的是哪条？为什么？
2. 讲给自己听：query 的 embedding 是哪来的？为什么 query 和 chunk 必须用同一个 embedding 模型？
3. ef_search 你设了吗？数据量小看不出差别——那它到底在什么时候重要？
4. 两路分数为什么不能直接比？如果非要"比"，你会怎么处理？（下周揭晓）
