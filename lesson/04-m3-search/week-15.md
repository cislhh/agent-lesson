# M3 第 15 周：服务化 + 评估调参 + M3 验收

## 本周目标与验收

- [ ] 目标：SearchService 正式化（契约 + 校验 + 降级 + 空间隔离）；建立检索评估与调参基础设施；完成 M3 里程碑验收
- [ ] 验收 1：`GET /api/search` 边界用例全过：空 query（400）、无效 spaceId（400）、纯标点 query（降级为向量路）、rerank 不可用（降级为 RRF top-5）
- [ ] 验收 2：`docs/retro/search-eval.md` ≥ 10 条 bad case，其中 3~5 条有根因分析（验证过，非猜测）
- [ ] 验收 3：至少一组调参对照实验记录在 `docs/retro/search-tuning.md`，结论可复述
- [ ] 验收 4：M3 验收演示录屏 `docs/retro/m3-demo.mp4` + 复盘 `docs/retro/m3.md` + PLAN.md 勾选 M3

**任务安排**：工作日隔天 3h → 任务 15.1、15.2、15.3；周末 6h → 任务 15.4。

---

## 任务 15.1 概念：检索质量评估（工作日约 1.5h）

### 为什么
"检索变好了没"不能靠感觉。没有评估，week-15.4 的调参就是瞎调；有了 bad case 表和指标，每个改动都能归因。这也是 M6 人工评估集的种子。

### 官方链接（只看这些部分）
- Precision@k / Recall@k / MRR 概念（信息检索入门，任一教程）：https://en.wikipedia.org/wiki/Evaluation_measures_(information_retrieval) （看 Precision/Recall、Ranking metrics 一节）
- RAGAS（了解即可，v1.1+ 才用，PLAN §3）：https://docs.ragas.io/

### 怎么学（写进笔记 `docs/learning/search-eval.md`）
1. **黄金问答对**：准备 10~20 个"真实业务问题"，每个标注"期望命中的 chunk"（人工从库里挑）。这是评估的地基，**必须来自真实使用场景**（自己 + 小圈子的真实疑问）。
2. **三个指标的直觉**（会算即可，不用深挖）：
   - **precision@k**：返回 top-k 里，相关 chunk 占的比例。检索好不好最直观的指标。
   - **recall@k**：所有相关 chunk 里，top-k 捞回了多少比例。衡量"漏没漏"。
   - **MRR**：第一个相关结果出现在第几位（倒数），衡量"最相关的排得靠前吗"。
3. **为什么 v1.0 人工评估够用**：数据量小（几百 chunk）、评估 query 几十条，人眼 + bad case 表就能支撑调参；自动化评估体系（RAGAS）要引入 Python 脚本和 LLM 判分，延到 v1.1（PLAN §3 已砍）。
4. **bad case 分类法**（沿用 week-13 的表）：
   - 漏召回（recall 问题）：期望 chunk 没进 top-k
   - 排序错（precision 问题）：相关 chunk 排太后面
   - 跨文档混淆：不同文档内容相似，捞错了
   - 分词/分片问题：分词切碎、分片把语义切断

### 验收
- 能设计 5 个评估 query 并说出每个的"期望命中"
- 能解释：precision@k 和 recall@k 分别抓什么问题？为什么 v1.0 不做 RAGAS？

### 常见坑
- 评估 query 全用"测试/你好"→ 无效。用真实业务问题。
- 指标当 KPI 卷 → 指标只是工具，bad case 的根因分析才是产出。
- 期望命中只标一个 chunk → 一个 query 通常有 2~3 个相关 chunk，recall 才算得动。

---

## 任务 15.2 概念：调参实验方法论（工作日约 1.5h）

### 为什么
M3 有一堆旋钮：chunk 大小、重叠率、topK、融合 k。乱拧的结果是"好像变好了，但不知道是哪个参数起的作用"。控制变量是调参的第一纪律。

### 怎么学（写进笔记 `docs/learning/tuning-method.md`）
1. **盘点旋钮与影响面**（哪些贵、哪些便宜）：

   | 旋钮 | 影响链路 | 改一次的成本 |
   |------|----------|--------------|
   | chunk 大小（M2 参数，如 256/512/1024 token） | 语义完整性 + 检索粒度，两路都受影响 | **贵**：要重新分片 + 重新 embedding + 重新分词入库 |
   | 重叠率（M2 参数，如 10%/25%） | 语义断裂程度 | 贵：同上 |
   | topK（检索候选数，当前 30） | 召回上限 + rerank 输入量 | **便宜**：改一个常量 |
   | 融合 k（当前 60） | 两路权重 | 便宜：改一个常量 |
   | rerank top_n（当前 5） | 最终条数 | 便宜 |

2. **控制变量法**：一次只动一个旋钮，其余不动；每次改动跑同一组评估 query（15.1 的黄金问答对），对比指标和 bad case 变化，记录实验矩阵：

   ```markdown
   | 实验 | 改动 | 评估结果（precision@5 / 命中率） | bad case 变化 | 结论 |
   |------|------|----------------------------------|---------------|------|
   | 基线 | topK=30, k=60 | ... | ... | ... |
   | E1 | topK=50 | ... | ... | ... |
   | E2 | k=100 | ... | ... | ... |
   ```

3. **顺序建议**：先调便宜的（topK、融合 k），确认收益后，再考虑重建 chunk（贵，动之前先想清楚）。**任何一次重建前，先备份评估基线**。
4. **预期方向**（知道"该往哪拧"）：
   - topK 调大 → 召回上限升、rerank 输入多（更贵更慢），收益递减（30 → 50 可能没区别）
   - 融合 k 调大 → 排名差异影响变小，两路"谁都有份"的倾向更强
   - chunk 调小 → 粒度细、检索准，但语义完整性差、embedding 上下文少；调大反之

### 验收
- 能设计一组 4 个实验（1 基线 + 3 对照），并预测每个改动的效果方向
- 能解释：为什么 chunk 大小改动最贵？控制变量为什么是纪律不是洁癖？

### 常见坑
- 同时改 topK 和融合 k → 结果变了不知道怪谁。
- 用"感觉变好了"当结论 → 必须有评估 query + 记录。
- 动 chunk 参数不重建 → 白改（M2 的入库管道参数没变，检索结果当然不变）。
- 调参实验不存档 → 下次调参重复劳动。全部写进 `docs/retro/search-tuning.md`。

---

## 任务 15.3 动手：SearchService 正式化（工作日约 3h）

### 为什么
`/api/search` 从"调试接口"升级成"产品接口"：M4 问答要调它，契约必须稳定、边界必须兜住。这步把前两周的临时代码收口。

### 怎么做（命令级）

**第 1 步：参数校验（Zod——PLAN 决策 14：Zod 是 LLM 契约层工具）**

`apps/server/src/search/search.dto.ts`：

```typescript
import { z } from 'zod';

export const SearchQuerySchema = z.object({
  query: z.string().min(1, 'query 不能为空').max(500, 'query 过长'),
  spaceId: z.string().uuid('spaceId 必须是 UUID'),
  topK: z.coerce.number().int().min(1).max(20).default(5),
});

export type SearchQuery = z.infer<typeof SearchQuerySchema>;
```

在 controller 里校验：

```typescript
@Get()
search(@Query() query: unknown) {
  const parsed = SearchQuerySchema.parse(query); // 抛 ZodError → 400
  return this.search.search(parsed.query, parsed.spaceId, parsed.topK);
}
```

> 与 class-validator 的关系：NestJS 默认用 class-validator（M0 全局 ValidationPipe），但 PLAN 把 Zod 定位为 LLM 契约层工具——这里用 Zod 保持一致；若你想统一用 class-validator 也没错，**二选一，别混**。

**第 2 步：空分词兜底正式化**

`search()` 开头加（week-12 只是 keyword 路兜底，这里整链兜底）：

```typescript
const tokens = tokenize(query);
if (tokens.length === 0) {
  // query 全是标点/空白：关键词路无意义，退化为纯向量检索
  const vec = await this.vectorSearch(query, spaceId, 5);
  return vec.map((c, i) => ({ ...c, rank: i + 1, source: 'rerank' as const }));
}
```

**第 3 步：连接级 ef_search + 检索函数收口**

- 向量检索 SQL 前确保 `hnsw.ef_search` 已设置：在 `vectorSearch` 里用 `SET LOCAL hnsw.ef_search = ${efSearch}` 包进事务，或初始化连接池时执行（以你 Prisma 连接配置为准）。写进代码注释，说明它是**连接级 GUC**。
- `search()` 的 topK：把 `rerank top_n` 与最终条数统一由参数 `topK`（默认 5）控制，RRF 输入仍固定 30。

**第 4 步：降级与错误处理收口**

- rerank 失败（429/超时/网络）→ 已降级（week-14）；正式化时**把降级原因打进日志**（`logger.warn` 带 status/totalTokens），便于月底看限流频率。
- embedding 失败（key 失效/限流）→ 同样降级：退回纯关键词路；两路都失败 → 返回空数组 + 日志，绝不 500。
- 校验失败（ZodError）→ 400 + 明确 message，不要裸抛。

**第 5 步：契约文档**

写 `docs/design/search-api.md`：
- 请求：`GET /api/search?query=…&spaceId=…&topK=5`
- 响应：`SearchResult[]`（`chunkId/documentId/headingPath/content/score/rank/source`）——**documentId + headingPath 是 M4 引用溯源要用的字段，契约里写清"M4 依赖"**
- 行为：按 spaceId 过滤（多租户隔离）；rerank 失败降级语义；空分词降级语义
- 鉴权边界：**M3 只做"按传入 spaceId 过滤"**；成员权限校验沿用 M1 Guard（已实现则套上 `JwtAuthGuard` + 校验成员关系，未实现则明确标注"M4 补"，别在 M3 扩大范围）

### 验收
- 边界用例 curl 全过（空 query / 无效 spaceId / 纯标点 query / 模拟 rerank 失败）
- `docs/design/search-api.md` 完整，M4 依赖字段有标注
- 能讲清：降级有哪几级？为什么 rerank 失败不能 500？

### 常见坑
- 校验放 controller 还是 service → 校验在边界（controller/DTO），业务逻辑在 service，别混。
- 忘了空间隔离 → 检索串空间（严重）。SQL 里 `WHERE "spaceId" = ...` 永不可少，M4 复用前先讲清这行。
- Zod 抛错默认 500 → 需要异常过滤器把 ZodError 转 400（NestJS 全局 Filter 或 controller 里 catch），否则校验形同虚设。
- 鉴权边界含糊 → 明说"M3 做过滤、不做权限校验"，避免和 M1 的 Guard 职责打架。

---

## 任务 15.4（周末 6h）评估跑批 + 调参实验 + M3 验收

### 为什么
M3 的句号：把 12~14 周攒的链路用"评估 + 调参"验证一遍，产出能拿出手的演示和复盘。这也是 M6 人工评估集的第一批语料。

### 怎么做（命令级）

**第 1 步：评估跑批脚本** `apps/server/scripts/eval-search.ts`

- 输入：`docs/retro/eval-queries.json`（15.1 设计的 10~20 条真实 query，含 `expectedChunkIds`）
- 对每条 query 跑 `search()`（或直接调 service），输出对比表：

```json
{
  "queries": [
    { "query": "向量数据库怎么建索引", "expectedChunkIds": ["chunk-uuid-1"] }
  ]
}
```

脚本输出每条的：关键词 top-3 命中 / 向量 top-3 命中 / RRF top-3 命中 / rerank top-3 命中 / 整体命中数——先不追求自动化指标，**人眼 + 表格**就是 v1.0 的评估。

**第 2 步：bad case 根因分析**

- 挑 3~5 条最痛的 bad case，逐条验证根因（不再是猜测）：
  - 分词问题 → 打印 `tokenize(query)` 和 chunk 的 tokens，看词对不对得上
  - 分片问题 → 看 chunk 内容是否语义断裂（重叠率不够？heading 切错？）
  - embedding 问题 → 看向量路是否根本没召回（query embedding 质量？）
  - 两路都漏 → 是不是资料本身库里没有？→ 这算"补文档"问题，记进 M6 评估集
- 根因写回 `docs/retro/search-eval.md`（状态改成"已验证"）

**第 3 步：调参实验（至少一组）**

按 15.2 的方法做 1~2 组对照（建议先做便宜的）：
- 实验组 1：融合 k = 30 / 60 / 100（只改常量，跑同一组 query，对比命中数）
- 实验组 2（可选）：topK = 20 / 30 / 50
- 记录进 `docs/retro/search-tuning.md`：基线 + 每实验的参数、结果、结论（哪个参数值得继续调、哪个没差别）

**第 4 步：M3 验收演示 + 复盘 + 更新 PLAN.md**

- 演示脚本（录屏用）：
  1. 打开 `/debug/search`，输入 1 个真实业务问题 → 展示四列对比，指着 rerank 列讲"为什么它是最终结果"
  2. 对着 `docs/design/search-api.md` 讲链路图：query → 粗排 30 → 融合 30 → 精排 5
  3. 讲 5 分钟"为什么顺序是粗排 → 精排"（海选→决赛类比 + 成本账）
  4. 展示 bad case 表 + 调参实验记录
- 录屏存 `docs/retro/m3-demo.mp4`
- 复盘写 `docs/retro/m3.md`（学到了什么 / 卡在哪 / M4 前要补什么）
- 更新 PLAN.md：§5 勾选 M3；如有新决策（如 topK 定值）写进决策表

### 验收
- README.md 的 M3 验收标准全部打勾
- `eval-search.ts` 跑通并输出对比表；`search-eval.md` ≥ 10 条且 3~5 条"已验证"根因
- `search-tuning.md` ≥ 1 组对照实验 + 结论
- `docs/retro/m3-demo.mp4` + `docs/retro/m3.md` + PLAN.md 更新，git 已提交

### 常见坑
- 评估跑批在无数据环境跑 → 先确认测试空间有真实文档（自举：docs/ 学习笔记入库！PLAN 决策 16）
- 调参实验没有基线 → 无法归因。先跑一次"当前参数"当基线再动参数。
- 演示时 rerank 恰好限流 → 录屏前先跑通并缓存；演示脚本里准备好降级话术（"限流了正好演示降级"）。
- 复盘只写"完成了"→ 复盘要写"学到了什么/哪里卡住/下一步"，参考 M0 的复盘格式。

---

## 产出物清单（本周）

- [ ] `docs/learning/search-eval.md`（指标 + 评估方法论）
- [ ] `docs/learning/tuning-method.md`（旋钮盘点 + 控制变量 + 实验矩阵模板）
- [ ] `SearchQuerySchema`（Zod 校验）+ ZodError → 400 处理
- [ ] 空分词/embedding 失败/rerank 失败三级降级收口
- [ ] `docs/design/search-api.md`（契约 + 链路图 + M4 依赖标注）
- [ ] `apps/server/scripts/eval-search.ts` + `docs/retro/eval-queries.json`
- [ ] `docs/retro/search-eval.md`（≥10 条，3~5 条根因已验证）
- [ ] `docs/retro/search-tuning.md`（≥1 组对照）
- [ ] `docs/retro/m3-demo.mp4` + `docs/retro/m3.md` + PLAN.md 更新
- [ ] 已提交 git

## 复盘问题（周日晚写进 docs/retro/m3.md）

1. 检索链路最终停在哪些参数上（topK / 融合 k / chunk 大小 / 重叠率）？为什么？
2. 挑一个已经验证根因的 bad case，完整讲一遍：现象 → 猜测 → 验证 → 结论。
3. 如果现在被面试官问"为什么检索要粗排→精排"，你能用 2 分钟讲清楚吗？（录音听一遍）
4. M4 要基于 `GET /api/search` 做问答——这个接口还缺什么？（契约、鉴权、降级……列清单）
