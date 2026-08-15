# M2 入库管道（第 7-11 周）—— 从一份 Markdown 到可检索的向量分片

## 本阶段目标

做完 M2，你将得到：

1. **一条真实可跑的入库管道**：上传 Markdown → 清洗 → 标题感知两层分片 → BGE-M3 向量化 → pgvector 入库 → HNSW 索引 → 最近邻可查询
2. **一套文档状态机**：`PENDING → PROCESSING → INDEXED / FAILED`（含失败原因字段），前端能实时看到每篇文档走到哪一步、失败在哪
3. **一个能用的前端上传与列表页**：拖拽上传 + 进度条、状态徽章、失败原因展示、自动轮询刷新
4. **幂等能力**：重复上传同一份文件被识别、不重复入库；更新文档 = 删旧分片整篇重建

你将学会（每个都能讲清楚）：HTTP 文件上传与 multer、状态机思维、为什么分片与重叠窗口、Markdown 标题感知切分、向量与余弦相似度、Embedding API 协议与批量重试、pgvector 与 raw SQL、HNSW 图索引、checksum 幂等、前端轮询取舍。

**这是全项目概念最密的阶段**（也是面试最常被问深的一段）：分片、向量、索引这三件事是 M3 混合检索、M4 问答的地基。宁可慢，不要跳；每个概念过"能讲清楚"关再往前走。

## 时长与预算

5 周 × 13.5h ≈ **67.5h**。工作日隔天 3h 做概念任务（每周两个），周末 6h 做整块开发任务。每周末任务都建立在前一个周末任务之上——**不要攒到周末一次性补**，概念没消化，开发必然卡壳。

## 验收标准（M2 结束必须能演示）

- [ ] 用浏览器上传一篇真实 Markdown（`docs/learning/` 里的学习笔记，≥2 篇）→ 状态从 PENDING 走到 INDEXED
- [ ] `psql` / Prisma Studio 里能看到 `Chunk` 表：每篇文档对应多条分片，含 `headingPath`、`position`、`tokenCount`、非空 1024 维 `embedding`
- [ ] 一条 `$queryRaw` 最近邻查询返回按相似度排序的结果（写进 `scripts/search.ts`，能演示）
- [ ] 重复上传同一文件 → 被识别（`duplicate`），数据库不新增记录
- [ ] 前端上传页有拖拽 + 进度条；文档列表有状态徽章与失败原因；状态自动刷新
- [ ] 上传非 .md / .markdown 文件、超过 2MB 的文件都被拒绝，前端有明确报错
- [ ] 录屏存 `docs/retro/m2-demo.mp4`，M2 复盘写进 `docs/retro/m2.md`

## 学习点清单（概念任务，验收 = 能讲清楚）

| 概念 | 验收问题 |
|------|----------|
| HTTP 文件上传 | 为什么文件上传用 multipart/form-data 而不是 application/json？boundary 是什么？为什么 mimetype 不可信？ |
| 状态机 | 为什么上传后不直接同步处理完？四个状态各在什么时候进入？失败卡在哪儿、怎么兜底？ |
| 分片原理 | 为什么不能整篇 embedding？chunk 多大合适（500-800 token）？重叠 10-15% 解决什么问题？"切在段落中间语义断裂"是什么意思？ |
| Markdown 结构切分 | MarkdownHeaderTextSplitter 怎么按标题切？为什么还要 RecursiveCharacterTextSplitter 二次切？headingPath 怎么组装？ |
| 向量与相似度 | 什么是向量？余弦相似度怎么算？为什么语义相近的文本向量方向相近？为什么"检索与生成是两类模型"（PLAN 决策 10）？ |
| Embedding API | OpenAI 兼容的 /v1/embeddings 请求/响应长什么样？为什么批量？batch 的真相是数量还是 token 预算？为什么指数退避重试、哪些错误不能重试？ |
| pgvector 与 raw SQL | 为什么 `Unsupported("vector(1024)")` 列只能走 raw SQL？vector 字面量怎么写？`$queryRaw`/`$executeRaw` 参数化怎么防注入？ |
| 向量索引 | 暴力扫描为什么慢？HNSW 为什么快？m / ef_construction / ef_search 各管什么？为什么换 embedding 模型必须重建索引？ |
| 幂等与更新 | checksum 为什么能识别"完全相同"却识别不了"相似"？为什么 v1.0 用整篇重建而不是增量索引（PLAN §3 砍掉项）？ |
| 前端轮询 | 为什么进度条到 100% ≠ 处理完成？为什么这里用 setInterval 轮询而不是 SSE？为什么 M5 才上 TanStack Query？ |

## 每周概览

| 周 | 主题 | 主要产出 | 文档 |
|----|------|----------|------|
| 7 | 上传与状态机 | 上传接口（mimetype+扩展名双校验 / 2MB 限制 / 返回 documentId）、文档状态机落库、前端最小上传验证 | week-07.md |
| 8 | 清洗与分片 | 清洗管线、标题感知两层分片、headingPath、真实笔记切出分片落库（暂未嵌入） | week-08.md |
| 9 | Embedding | 向量概念、手写 fetch 调硅基流动 BGE-M3、批量+指数退避重试、chunks 全部嵌入 + tokenCount | week-09.md |
| 10 | pgvector 入库 | `$executeRaw` 以 vector 字面量入库、HNSW 索引、管道串通、最近邻查询验证 | week-10.md |
| 11 | 幂等 + 前端 + 验收 | checksum 查重、整篇重建更新、上传页/文档列表/轮询、M2 端到端验收 + 复盘 | week-11.md |

## 产出物清单

- `docs/learning/`：`http-upload-multer.md`、`chunking.md`、`embedding-vectors.md`、`embedding-api.md`、`pgvector-hnsw.md`、`idempotency-polling.md`
- `docs/design/ingestion-pipeline.md`（管道架构图 + 状态机图，mermaid，week-07 起逐步完善，week-10 定稿）
- 代码：documents 模块（上传/列表/详情/更新）、ingestion 模块（清洗/分片/嵌入/入库）、`scripts/embed.ts`、`scripts/search.ts`、HNSW 索引迁移
- `docs/retro/m2.md` + `docs/retro/m2-demo.mp4`
- **平台自举**：`docs/learning/` 的学习笔记成为平台第一批真实入库语料（PLAN §1 决策 16）

## 常见总坑（先看再开工）

1. **embedding API 限流/超时是常态，重试必须做**——不重试，几十个 chunk 的请求会随机失败，状态机整天 FAILED（week-09）
2. **1024 维必须与 schema 一致**；换 embedding 模型 = 改 schema + 清空旧向量 + 重建 HNSW 索引（week-10）
3. **`Unsupported("vector(1024)")` 列只能走 raw SQL**——Prisma 普通 API（`prisma.chunk.create` 带 embedding）直接报错（week-10）
4. **RecursiveCharacterTextSplitter 的 chunkSize 单位是"字符"，不是 token**——"500-800 token"要换算（中文约 1 字 ≈ 1 token），或换 `lengthFunction` 精确控制（week-08）
5. **表名带引号**：schema 没配 `@@map` 时表名是 `"Chunk"`，raw SQL 里大小写和引号都不能错（week-10）
6. **mimetype 由客户端声明、可以伪造**——双校验（mimetype + 扩展名）缺一不可，扩展名是硬条件（week-07）
7. **批量嵌入的真相是"总 token ≤ 模型上下文"**（BGE-M3 上限 8192）——固定 batch 32 只对短文本成立，中文 600-token 分片要按 token 预算攒批（week-09）
8. **先估费用再跑大批量**——分片数 × 平均 token = 总 token，乘以官网实时单价；一篇笔记几分钱，但一次性灌 100 篇前必须算（week-09）
9. **状态机必须有 FAILED 兜底**——任何异常都要 catch 并写 `errorMessage`，否则文档永远卡在 PROCESSING（week-07）
10. **中文文件名乱码**：multer 对非 ASCII 文件名按 latin1 解码，要 `Buffer.from(name, "latin1").toString("utf8")` 修正（week-07）
