# M3 混合检索（第 12-15 周）—— 从"能存"到"能找"：中文 BM25 + 向量 + RRF 融合 + Rerank 精排

## 本阶段目标

做完 M3，你将得到：

1. **中文关键词检索**：Postgres 全文检索（tsvector + GIN + ts_rank）在应用层中文分词（@node-rs/jieba）的配合下，能按关键词搜到对应 chunk
2. **向量检索查询链路**：衔接 M2 的 BGE-M3 embedding + HNSW 索引，`ORDER BY embedding <=> $1::vector` 查最近邻
3. **RRF 融合**：关键词 + 向量两路候选按排名融合（`1/(k + rank)`，k=60），解决"两路分数不可比"
4. **Rerank 精排**：手写硅基流动 `BAAI/bge-reranker-v2-m3` 交叉编码器，top-30 → top-5
5. **服务化的 SearchService**：输入 `query + spaceId`，输出 top-5 chunks（含 `documentId / headingPath / content`），按空间隔离，供 M4 问答调用
6. **调试与评估基础设施**：四路结果可视化对比、bad case 记录表、调参实验记录

你将学会（每个都能讲清楚）：中文分词为什么难、BM25 为什么能打分、为什么 Postgres 默认分词器对中文无效、tsvector/GIN 怎么工作、为什么两路分数不可比、RRF 为什么用排名、双塔模型 vs 交叉编码器的原理差异、为什么检索必须是"粗排 → 精排"两段、检索质量怎么评估、调参怎么控制变量。

## 时长与预算

4 周 × 13.5h ≈ **54h**。工作日碎片时间做概念任务（12.1-12.3、13.1-13.3、14.1-14.3、15.1-15.3），周末 6h 做开发任务（12.4、13.4、14.4、15.4）。

API 预算：rerank 按 token 计费，每次检索约 30 条 × 500 字符 ≈ 几万 token 以内，月成本几元量级（以硅基流动定价页为准）。Embedding 查询复用 M2 的 key。

## 验收标准（M3 结束必须能演示）

- [ ] 用一个**真实业务问题**展示四列对比：关键词 top-5 / 向量 top-5 / RRF 融合 top-5 / rerank 后 top-5（前端调试页或截图）
- [ ] `GET /api/search?query=…&spaceId=…` 返回 5 条 chunks（每条含 `documentId` + `headingPath` + `content`），按 spaceId 过滤生效
- [ ] 能对着演示讲 5 分钟："为什么检索顺序是粗排 → 精排"，并能画出两段式流程
- [ ] `docs/retro/search-eval.md` 有 ≥ 10 条 bad case 记录（含根因猜测）
- [ ] 至少一组调参对照实验记录（`docs/retro/search-tuning.md`）
- [ ] 录屏存 `docs/retro/m3-demo.mp4`，复盘写 `docs/retro/m3.md`，PLAN.md 勾选 M3

## 学习点清单（概念任务，验收 = 能讲清楚）

| 概念 | 验收问题 |
|------|----------|
| 中文分词 | 为什么 Postgres 默认分词器对中文无效（整句一个 token）？jieba 靠什么分词？新词（OOV）怎么识别？ |
| BM25 | 为什么纯词频不够？IDF 起什么作用？为什么长文档要惩罚？k1 / b 参数各控制什么？ |
| tsvector / GIN | tsvector 存什么？为什么 GIN 适合全文检索？ts_rank 与 ts_rank_cd 的区别？simple 配置 vs english 配置？ |
| 向量检索 | `<=>` 算子算什么？similarity 与 distance 的关系？为什么查询要 `LIMIT 30` 而不是全量排序？ |
| HNSW 查询参数 | ef_search 是什么？调大/调小各有什么代价？与建索引时的 ef_construction 什么关系？ |
| RRF 融合 | 为什么用排名不用原始分数？`1/(k + rank)` 里 k=60 的直觉？融合后为什么取 top-30？ |
| 双塔 vs 交叉编码器 | 两者架构差异？为什么精排不能用向量相似度代替？计算成本差多少量级？ |
| 两段式检索 | 为什么先粗排后精排？粗排/精排各处理多少候选？每阶段的时间量级？ |
| 检索评估 | precision@k 是什么？为什么 v1.0 人工评估够用（RAGAS 延 v1.1）？bad case 表怎么记？ |
| 调参方法论 | 为什么一次只调一个参数？chunk 大小 / 重叠率 / topK / 融合 k 各自影响哪条链路、哪个最便宜？ |

## 每周概览

| 周 | 主题 | 主要产出 | 文档 |
|----|------|----------|------|
| 12 | 中文分词 + BM25 关键词检索 | tokens 列 + tokensTsv 生成列 + GIN 索引 + `keywordSearch` 接口 | week-12.md |
| 13 | 向量检索 + 两路对比 | `vectorSearch` + SearchService 雏形 + 两路对比接口 + bad case 表 | week-13.md |
| 14 | RRF 融合 + Rerank 精排 | `rrf()` 工具 + rerank fetch client + 完整 `search()` 链路 + 前端四列对比页 | week-14.md |
| 15 | 服务化 + 评估调参 + 验收 | SearchService 正式化 + 评估跑批 + 调参实验 + M3 演示录屏 | week-15.md |

## 产出物清单

- 概念笔记（`docs/learning/`）：`chinese-fulltext.md`、`bm25.md`、`vector-search.md`、`hnsw-params.md`、`rrf.md`、`cross-encoder.md`、`search-eval.md`、`tuning-method.md`
- 设计文档：`docs/design/search-api.md`（SearchService 契约）
- 复盘与评估：`docs/retro/search-eval.md`（bad case 表）、`docs/retro/search-tuning.md`、`docs/retro/w12.md`~`w15.md`、`docs/retro/m3-demo.mp4`、`docs/retro/m3.md`
- 代码：`apps/server/src/search/`（tokenizer / SearchService / rrf / rerank client / controller）、chunks 表 tokens 迁移、前端 `/debug/search` 四列对比页
- `PLAN.md` 更新（勾选 M3，§5）

## 常见总坑（先看再开工）

1. **入库分词与查询分词不是同一套配置** → 检索不到。必须共用同一个 `tokenize()` 函数，且 tokens 列用**空格**分隔（`simple` 配置按空格切）。
2. **nodejieba 原生依赖编译失败** → 优先用 `@node-rs/jieba`（Rust 预编译二进制），nodejieba 是 C++ 需要本地编译（macOS 要 Xcode CLT、Linux 要 build-essential）。
3. **tokens 列没同步更新** → 旧 chunk 搜不到。用 tsvector **生成列**（`GENERATED ALWAYS AS (to_tsvector('simple', tokens)) STORED`）让数据库自动保证；新增列后必须跑 backfill 脚本重写已有 chunk。
4. **query 分词为空没兜底** → 关键词路直接崩或返回空。分词结果为空时跳过关键词路，只用向量路。
5. **两路分数直接相加/比较** → 量纲不同（ts_rank 稠密 0~1 vs 余弦距离 0~2），必须用排名（RRF）融合。
6. **rerank 失败导致整个接口 500** → 必须降级：rerank 异常时返回 RRF 融合的 top-5。
7. **忘了设置 `hnsw.ef_search`** → 一直在用默认 40；它是会话级 GUC，每个连接都要设。
8. **rerank 输入 documents 不截断** → 30 条全文进 rerank，token 费用和延迟都失控；每条截断到 ~500 字符。
9. **评估 query 用"测试测试"** → 没意义。评估必须用真实业务文档里会问的问题（自己 + 小圈子的真实疑问）。
10. **rerank 的 `results[].index` 是输入数组下标**，不是 chunkId——融合后必须用 index 回查候选数组。
