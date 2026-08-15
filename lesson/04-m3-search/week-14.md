# M3 第 14 周：RRF 融合 + Rerank 精排（完整链路打通）

## 本周目标与验收

- [ ] 目标：理解"为什么两路分数不可比 → RRF 用排名融合"；理解"双塔 vs 交叉编码器 → 为什么必须粗排→精排"；实现 `rrf()` 融合 + 手写硅基流动 rerank client + 完整 `search()` 链路；前端四列对比调试页上线
- [ ] 验收 1：`GET /api/search?query=…&spaceId=…` 返回 rerank 后的 top-5（含 `chunkId/documentId/headingPath/content/score/rank/source`）
- [ ] 验收 2：前端 `/debug/search` 页面能展示四列对比：关键词 top-5 / 向量 top-5 / RRF top-5 / rerank top-5
- [ ] 验收 3：能合上文档讲：为什么 rerank 的 `results[].index` 是输入数组下标？rerank 失败时接口为什么还能工作？

**任务安排**：工作日隔天 3h → 任务 14.1、14.2、14.3；周末 6h → 任务 14.4。

---

## 任务 14.1 概念：RRF——为什么用排名不用分数（工作日约 1.5h）

### 为什么
关键词路和向量路各给出一份 top-30，怎么合并成一份？直觉是"两路分数加权相加"——**但这是错的**，因为两路分数根本不可比。RRF（Reciprocal Rank Fusion）用排名代替分数，是工业界默认解法。

### 官方链接（只看这些部分）
- RRF 原始论文（Cormack et al., SIGIR 2009，读摘要 + 公式即可）：https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf
- 通俗讲解（可选）：https://www.elastic.co/guide/en/elasticsearch/reference/current/rrf.html （Elasticsearch 的 RRF 文档，看"Reciprocal rank fusion"一节）

### 怎么学（写进笔记 `docs/learning/rrf.md`）
1. **为什么分数不可比**（这是核心）：
   - 关键词路 score = `ts_rank_cd`：稠密的 0~1 分数，绝大部分文档挤在 0~0.1，区分度差。
   - 向量路 score = `1 - cosine distance`：0~2 量纲换算来的，分布完全不同。
   - 就算都归一化到 0~1，两路的"高分"含义也不同——关键词路的高分 = 词出现得密，向量路的高分 = 方向接近。**没有统一的物理含义，相加就是硬凑**。
2. **排名是序数，天然可比**：第 1 名、第 5 名，在任何一路里含义一致。排名只依赖"相对顺序"，对分数分布、异常高分鲁棒。
3. **公式**：每个文档在每路的贡献 = `1 / (k + rank)`，把出现在各路的名次贡献加起来：
   ```
   RRF_score(d) = Σ_i  1 / (k + rank_i(d))
   ```
   - 第 1 名贡献 `1/(k+1)`，第 30 名贡献 `1/(k+30)`——**只在某一路出现且排名靠后，贡献小；两路都靠前，贡献大**。这正是融合的意义：两路都认可的更可信。
   - **k=60 的直觉**：k 越大，名次差异对分数的影响越小（第 1 名和第 30 名都接近 1/k，谁都拉不开差距）。k=60 是 Lucene/ES 的常见经验值，稳。
4. **手算一个例子**（写进笔记，验收要会）：
   - 文档 A：关键词路第 1，向量路第 10 → `1/61 + 1/70 ≈ 0.0307`
   - 文档 B：关键词路第 5，向量路第 2 → `1/65 + 1/62 ≈ 0.0315`
   - B 胜出——它"两路都靠前"，比"一路登顶一路垫底"的 A 更稳。
5. **融合后取 top-30**：不是 top-5——因为下一步 rerank 需要足够候选（30 是 rerank 输入的上限经验值）。先融到 30，再精排到 5。

### 验收
- 能回答：为什么不能直接加权相加两路分数？排名为什么可加？
- 能徒手算两个文档的 RRF 分数并判断谁胜出
- 能解释：k 调大/调小会怎样改变融合结果？

### 常见坑
- rank 从 1 开始计数（第 1 名 rank=1，贡献 `1/(k+1)`），别从 0。
- 文档只出现在一路 → 只加一路的贡献，不惩罚也不奖励。
- 把融合结果直接当最终答案 → 不对，融合是"粗排"，精排在 rerank（14.2/14.4）。

---

## 任务 14.2 概念：双塔 vs 交叉编码器 + 为什么两段式（工作日约 1.5h）

### 为什么
BGE-M3 是 embedding 模型（双塔），rerank 用的是 bge-reranker-v2-m3（交叉编码器）。不懂这两者的架构差异，就讲不清"为什么检索要先粗排再精排"——这是 M3 验收的核心讲点。

### 官方链接（只看这些部分）
- sentence-transformers 交叉编码器示例（看"为什么需要交叉编码器"的引言）：https://www.sbert.net/examples/applications/cross-encoder/README.html
- FlagEmbedding（BGE 系列官方，看 BGE-reranker 部分）：https://github.com/FlagOpen/FlagEmbedding

### 怎么学（写进笔记 `docs/learning/cross-encoder.md`）
1. **双塔（bi-encoder）= embedding 模型**（BGE-M3 就是）：
   - query 单独过一个编码器 → 一个向量；doc 单独过编码器 → 一个向量。
   - 相关性 = 两个向量的相似度（余弦）。
   - **关键性质**：doc 向量可以**离线算好存库**（M2 干的），查询时只编码 query、做一次向量比较 → 快，能撑全库。
   - **软肋**：query 和 doc 的 token 之间**没有交互**——"包含关键词"和"语义相关"的细微差别抓不到，精度上限低。
2. **交叉编码器（cross-encoder）= rerank 模型**（bge-reranker-v2-m3 是）：
   - query 和 doc **拼接成一个序列**（`[CLS] query [SEP] doc [SEP]`）一起过编码器，输出一个 0~1 的相关性分数。
   - 每个 token 都能"看到"对方的 token，交互充分 → **分数准**。
   - **代价**：每一对 (query, doc) 都要跑一次完整前向 → O(N) 次推理。N 是全库 chunk 数时完全不可行。
3. **两段式的根本原因 = 计算成本**：
   ```
   全库 5000 chunks：
     双塔粗排：一次 query 编码 + 5000 次向量比较（毫秒级）→ 筛出 30
     rerank 精排：30 次交叉编码器推理（秒级）→ 筛出 5
   如果全库直接 rerank：5000 次交叉编码器推理（分钟级 + 真金白银的 token 费）→ 不可行
   ```
   类比：海选（便宜、量大、粗糙）→ 复赛 → 决赛（贵、量小、精细）。**这就是"为什么顺序是粗排 → 精排"**。
4. **概念纠偏**（面试爱挖）：BGE-M3 和 bge-reranker-v2-m3 都是 BGE 家族，但**一个是双塔 embedding、一个是交叉编码器**，用途不同——前者做召回（粗排），后者做精排。别混。

### 验收
- 能画出双塔 vs 交叉编码器的架构差异（各自输入/输出是什么）
- 能算账：5000 chunks 全 rerank 要多少次推理？两段式各多少次？
- 能回答：为什么精排不能用向量相似度代替？（双塔无交互、精度上限低）

### 常见坑
- 把 rerank 当"更牛的 embedding"→ 错，它是另一种架构。
- 以为 rerank 能直接在全库上跑 → 算算账就知道不行，这就是两段式存在的原因。
- 概念懂了但说不出"为什么"→ 对着"海选→决赛"类比讲一遍，讲顺为止。

---

## 任务 14.3 动手：手写硅基流动 rerank client（工作日约 1.5h）

### 为什么
精排的 API 调用要自己写。**langchainjs 没有 BGE-reranker 的官方集成**，原因：① langchainjs 的 rerank 集成本来就少（只覆盖 Cohere/Voyage 等海外模型）；② 硅基流动不是 langchainjs 官方 provider；③ rerank 就是一个 HTTP POST，手写 20 行，比引一个库还可控。这也是"代码可以给 AI 写，但接口要自己讲得清"的典型。

### 官方链接（只看这些部分）
- 硅基流动文档（Rerank API 参考）：https://docs.siliconflow.cn/ （进文档站导航到「API 参考 → Rerank」；路径变化就搜 rerank）
- 硅基流动控制台（拿 key / 查用量）：https://cloud.siliconflow.cn

### 怎么学
1. **读文档确认三件事**（写进笔记）：请求 URL、请求体字段、响应结构。标准形态：
   - `POST https://api.siliconflow.cn/v1/rerank`
   - 请求体：`{ model: "BAAI/bge-reranker-v2-m3", query, documents, top_n }`
   - 响应：`results: [{ index, relevance_score }]`——**`index` 是 documents 输入数组的下标，不是 chunkId**（重要，14.4 要用它回查）
2. **写 client** `apps/server/src/search/rerank.client.ts`：

```typescript
const SILICONFLOW_BASE = 'https://api.siliconflow.cn';
const RERANK_MODEL = 'BAAI/bge-reranker-v2-m3';

export interface RerankResult {
  index: number;         // documents 输入数组下标
  relevance_score: number;
}

export class RerankClient {
  constructor(private readonly apiKey: string) {}

  async rerank(options: {
    query: string;
    documents: string[];  // 已截断的文本（每条 ~500 字符）
    topN: number;
  }): Promise<{ results: RerankResult[]; totalTokens: number }> {
    const res = await fetch(`${SILICONFLOW_BASE}/v1/rerank`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: RERANK_MODEL,
        query: options.query,
        documents: options.documents,
        top_n: options.topN,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`rerank ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = await res.json();
    return { results: data.results, totalTokens: data.usage?.total_tokens ?? 0 };
  }
}
```

   API key 从环境变量读（`process.env.SILICONFLOW_API_KEY`，别硬编码进代码/仓库）。
3. **写测试脚本** `apps/server/scripts/rerank-test.ts`：把 30 条真实 chunk 的 content（截断到 500 字符）喂进去，`top_n: 5`，打印 `index` + `relevance_score`。
4. **边界与费用意识**（写进笔记）：
   - **429**：限流（免费额度有 RPM/TPM 限制）→ 退避重试，或直接降级（14.4）。
   - **401**：key 错/没额度。
   - **费用**：按 token 计（query + documents 总长），所以 documents 必须截断；`totalTokens` 打日志，方便月底对账。价格以官网定价页为准，量级是"每次检索几千 token"。

### 验收
- `npx tsx scripts/rerank-test.ts` 输出 top-5 的 index + relevance_score
- 能说出：`index` 字段是什么意思？为什么 429 要处理？documents 为什么要截断？
- 能说出 langchainjs 没有官方集成的原因（三点）

### 常见坑
- 忘了截断 documents → 30 条全文进 rerank，token 费暴涨、响应变慢。**截断是必须的，不是优化**。
- 把 `index` 当 chunkId → 14.4 会错位。牢记它是输入数组下标。
- key 写死在代码里 → 用 `.env`（`SILICONFLOW_API_KEY=sk-...`），并确认 `.gitignore` 忽略 `.env`。
- 429 不处理 → 检索偶发失败，用户看到 500。降级策略 14.4 落地。

---

## 任务 14.4（周末 6h）RRF + rerank 接入 + 完整链路 + 前端四列对比页

### 为什么
M3 的核心交付物：一条 `query + spaceId → top-5` 的完整检索链路，和一个能"亲眼看到四路差异"的调试页。验收演示就靠它。

### 怎么做（命令级）

**第 1 步：rrf 工具** `apps/server/src/search/rrf.ts`：

```typescript
export interface RankedItem {
  chunkId: string;
  rank: number; // 从 1 开始
}

export interface RrfScore {
  chunkId: string;
  score: number;
  ranks: number[];
}

/** 多路候选按排名融合，返回前 topN（默认 30） */
export function rrf(lists: RankedItem[][], k = 60, topN = 30): RrfScore[] {
  const map = new Map<string, { score: number; ranks: number[] }>();
  for (const list of lists) {
    for (const item of list) {
      const entry = map.get(item.chunkId) ?? { score: 0, ranks: [] };
      entry.score += 1 / (k + item.rank); // rank 从 1 开始
      entry.ranks.push(item.rank);
      map.set(item.chunkId, entry);
    }
  }
  return [...map.entries()]
    .map(([chunkId, v]) => ({ chunkId, score: v.score, ranks: v.ranks }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}
```

**第 2 步：完整 `search()` 链路**（SearchService 新增）：

```typescript
async search(query: string, spaceId: string): Promise<SearchResult[]> {
  // ① 粗排：两路各取 30（并行）
  const [kw, vec] = await Promise.all([
    this.keywordSearch(query, spaceId, 30),
    this.vectorSearch(query, spaceId, 30),
  ]);

  // ② 融合：按排名合到 30
  const fused = rrf([
    kw.map((c, i) => ({ chunkId: c.chunkId, rank: i + 1 })),
    vec.map((c, i) => ({ chunkId: c.chunkId, rank: i + 1 })),
  ], 60, 30);

  // ③ 精排：rerank top-30 → top-5
  const byId = new Map([...kw, ...vec].map((c) => [c.chunkId, c]));
  const docs = fused
    .map((f) => byId.get(f.chunkId)!)
    .filter(Boolean)
    .map((c) => c.content.slice(0, 500)); // 截断：费用与延迟
  const docsById = fused.filter((f) => byId.has(f.chunkId)).map((f) => f.chunkId);

  let finalOrder: string[] = [];
  try {
    const { results } = await this.rerankClient.rerank({ query, documents: docs, topN: 5 });
    finalOrder = results.map((r) => docsById[r.index]); // index = documents 下标！
  } catch (e) {
    // ④ 降级：rerank 失败（429/网络/超时）→ 直接用融合 top-5，接口不 500
    this.logger.warn(`rerank failed, fallback to rrf: ${(e as Error).message}`);
    finalOrder = docsById.slice(0, 5);
  }

  // ⑤ 组装最终结果（M4 引用溯源需要的字段都在）
  return finalOrder.map((chunkId, i) => {
    const c = byId.get(chunkId)!;
    return {
      chunkId,
      documentId: c.documentId,
      headingPath: c.headingPath,
      content: c.content,
      score: 0,            // 精排分数可选：rerank 的 relevance_score 可回填
      rank: i + 1,
      source: 'rerank',
    } satisfies SearchResult;
  });
}
```

`SearchResult` 类型（`search.types.ts` 加）：

```typescript
export interface SearchResult {
  chunkId: string;
  documentId: string;
  headingPath: string;
  content: string;
  score: number;
  rank: number;
  source: 'rerank';
}
```

控制器 `GET /api/search`：

```typescript
@Get()
search(@Query('query') query: string, @Query('spaceId') spaceId: string) {
  return this.search.search(query, spaceId);
}
```

> 链路图（写进 docs/design/search-api.md）：`query` → 分词/embedding 并行 → 关键词 top-30 + 向量 top-30 → RRF 融合 top-30 → rerank top-5 → 组装（含 documentId/headingPath/content）。

**第 3 步：前端四列对比调试页 `/debug/search`**

`apps/web` 加一个路由（Vite React 19，用原生 fetch + useState，M5 才上请求库）：

- 输入框：query + spaceId + 按钮
- 调 `GET /api/search/compare?query=&spaceId=` 拿 `{keyword, vector}`，再调 `GET /api/search` 拿 rerank 结果；前端自己算 RRF 排名（把 rrf 逻辑复制一份到前端，或后端 compare 接口直接返回四列——**推荐后端返回四列**，前端只展示）
- 展示四列表格，每列 top-5：**关键词 / 向量 / RRF 融合 / rerank 后（最终）**，每行显示 `headingPath` + content 前 80 字符 + 分数，rerank 列高亮

```typescript
// compare 接口改造成返回四列（第 2 步基础上顺手做）
async compare(query: string, spaceId: string) {
  const kw = await this.keywordSearch(query, spaceId, 5);
  const vec = await this.vectorSearch(query, spaceId, 5);
  const final = await this.search(query, spaceId); // rerank 后
  const fused = rrf([...], 60, 5);                  // 融合 top-5（展示用）
  return { query, keyword: kw, vector: vec, rrf: fused, rerank: final };
}
```

**第 4 步：真实业务验证**

挑 3 个真实 query 跑四列，观察并记进 `docs/retro/search-eval.md`：
- rerank 后的 top-5 是不是比任意单路都稳？
- 有没有 rerank 把好结果排掉的情况？为什么？（记录，week-15 分析）

### 验收
- `GET /api/search` 返回 5 条（或 0 条兜底）`SearchResult`，字段齐全
- 前端 `/debug/search` 四列对比可见，rerank 列与 RRF 列有明显差异（好的方向）
- 拔掉 rerank key（或临时关掉网络）→ 接口仍返回融合 top-5，不 500
- 能讲清 `results[].index → docsById[index]` 这步为什么对

### 常见坑
- **index 错位**：rerank 返回的是 `documents` 数组的下标，必须映射回 `docsById`，不能直接当 chunkId 用。
- **降级路径别忘**：rerank 抛错时若没有 try/catch，接口 500——M4 问答会直接崩。降级是必须的。
- 前端跨域：后端 `enableCors()` M0 已开，若新端口/新域名再确认一次。
- `compare` 里把 RRF 在前后端各算一遍 → 两份逻辑会漂移。统一由后端算，前端只渲染。
- 融合后 `byId.get` 找不到 → 两路结果里没有该 chunkId（不可能，融合输入来自两路）——但 `filter(Boolean)` 防御性留着，TypeScript 不报错。

---

## 产出物清单（本周）

- [ ] `docs/learning/rrf.md`（为什么用排名 + 手算例子 + k 直觉）
- [ ] `docs/learning/cross-encoder.md`（双塔 vs 交叉编码器 + 两段式成本账）
- [ ] `apps/server/src/search/rrf.ts`
- [ ] `apps/server/src/search/rerank.client.ts` + `scripts/rerank-test.ts`
- [ ] `SearchService.search()` 完整链路（含降级）+ `GET /api/search`
- [ ] `docs/design/search-api.md`（链路图 + 契约草案）
- [ ] 前端 `/debug/search` 四列对比页
- [ ] `docs/retro/search-eval.md` 补本周 rerank 观察
- [ ] 已提交 git

## 复盘问题（周日晚写进 docs/retro/w14.md）

1. 找出一个"rerank 结果比单路好"的真实例子，讲清好在哪里。
2. 找出一个"rerank 反而排错"的例子（如有），记进 bad case，下周分析根因。
3. 讲给自己听：5000 chunks 为什么不能全量 rerank？用数字讲。
4. 手算 RRF：`k=60` 时，第 1 名和第 30 名的贡献差多少？k 调成 10 呢？
