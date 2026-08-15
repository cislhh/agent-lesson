# M2 第 9 周：Embedding——向量、API 与重试

## 本周目标与验收

- [ ] 目标：理解向量与余弦相似度、"检索与生成是两类模型"；手写 fetch 调硅基流动 BGE-M3；批量 + 指数退避重试；所有 chunks 填入 1024 维 embedding + 精确 tokenCount
- [ ] 验收 1：`scripts/embed.ts` 手写 fetch 调用成功，打印出 1024 维
- [ ] 验收 2：`SELECT COUNT(*) FROM "Chunk" WHERE embedding IS NULL` 返回 0（全部嵌入完成）
- [ ] 验收 3：能默写余弦相似度公式并讲清"为什么语义相近向量相近"；能解释"RAG 为什么需要两类模型"

**任务安排**：工作日隔天 3h → 任务 9.1、9.2；周末 6h → 任务 9.3。

---

## 任务 9.1 概念：向量、余弦相似度与"两类模型"（工作日约 2h）

### 为什么
Embedding 是整个 RAG 的数学地基。不懂向量，week-10 的 HNSW、M3 的混合检索全在黑箱里；懂向量，检索的每一步都能拆开讲。PLAN §1 决策 10 说"检索与生成是两类模型"——这是 RAG 架构的钥匙，本周必须讲透。

### 官方链接
- 余弦相似度：https://en.wikipedia.org/wiki/Cosine_similarity
- PLAN.md §1 决策 10（先读，这是本项目的权威表述）
- BGE-M3 模型卡：https://huggingface.co/BAAI/bge-m3
- （可选，数学直觉不够时看）3Blue1Brown 线性代数：https://www.3blue1brown.com/lessons/essence-of-linear-algebra

### 看哪部分
- 余弦相似度：只看公式和"为什么用夹角衡量相似"的直觉
- BGE-M3：只看"1024 维 dense"和"多语言（含中文）"
- 决策 10：整节读，记住"便宜检索器先筛 + 贵大脑只读几十 KB"

### 怎么学
1. **从 2 维开始想**：把"苹果"和"水果"想象成平面上的两个点（向量）。embedding 模型做的事，就是把"文字"映射成高维空间里的一个点——语义相近的文字映射到相近的位置。
   - 为什么相近？因为模型在训练时被要求"语义相同的句子，向量方向尽量一致"——**这是训练目标，不是巧合**。
2. **余弦相似度**：两个向量夹角 θ 的余弦，`cos(θ) = (A·B) / (|A||B|)`。夹角越小 → 余弦越接近 1 → 越相似。**只关心方向，不关心长度**——这就是为什么文本场景用余弦而不是欧氏距离：同义但详略不同的两段话长度差很多，方向却一致。
3. **手算一个 2 维例子**（写进笔记）：A=(1,0)、B=(2,0) 夹角 0° → 相似度 1；C=(0,1) 与 A 夹角 90° → 相似度 0。用这个例子把公式算一遍，别只看公式。
4. **"两类模型"为什么成立**（PLAN 决策 10 的展开）：
   - DeepSeek（生成模型）不会给你向量——它只负责"读 + 写"，官方没有 embedding 接口（GitHub issue #806/#1124 确认）
   - BGE-M3（embedding 模型）只负责"把文字变成向量"，不会生成回答
   - RAG 的分工：**便宜、快速的检索器（BGE-M3）先从几万片里筛出最相关的几十片**（向量近邻），**贵、慢的大脑（DeepSeek）只读这几十片（几十 KB）再写答案**。让 DeepSeek 读全库 = 又贵、又慢、又超上下文
5. **为什么选 BGE-M3**（能讲出选型理由才算学会）：
   - **中文效果好**：BGE 系列（北京智源 BAAI）是国内最主流的开源 embedding 家族，对中文优化充分；M3 是多语言版本，中文/英文混排都没问题
   - 1024 维适中（维度越高越贵越慢，512 以下表达力不够）
   - 支持最长 8192 token 输入（长段落友好）
   - 硅基流动托管，免自部署、免 GPU 成本（PLAN 决策 10 的落地方案）
6. 写进笔记 `docs/learning/embedding-vectors.md`。

### 验收
- 能默写余弦相似度公式，能用手算 2 维例子
- 能解释"为什么语义相近的文本，向量方向相近"（训练目标）
- 能解释"检索与生成是两类模型"在 RAG 架构里各负责什么、为什么这样分工
- 能说出选 BGE-M3 的三个理由

### 常见坑
- 把"向量相近"当"一定相关"——向量相近只说明"语义方向接近"（"苹果"和"乔布斯"可能很近），一个问水果一个问人，最终相关性要靠 M4 的 LLM 判断
- 混淆余弦相似度和欧氏距离——文本场景用余弦（与长度无关），向量数据库默认也常用余弦

---

## 任务 9.2 概念：Embedding API 协议 + 批量与重试（工作日约 1.5h）

### 为什么
所有国产 AI API（硅基流动、智谱、通义…）都是 OpenAI 兼容协议。理解协议本身，换厂商就只是改 baseURL 和 model——"协议 > 库"的工程智慧。

### 官方链接
- OpenAI Embeddings API（协议范本）：https://platform.openai.com/docs/api-reference/embeddings
- 硅基流动文档（Embeddings 接口）：https://docs.siliconflow.cn/cn/api-reference/embeddings/create-embeddings
- 硅基流动控制台（拿 key）：https://cloud.siliconflow.cn

### 看哪部分
- 请求体：`model` + `input`（数组）
- 响应：`data[].embedding`（float 数组）、`data[].index`、`usage.total_tokens`
- 不看：OpenAI 的其他接口

### 怎么学
1. 把请求/响应结构抄进笔记 `docs/learning/embedding-api.md`：
   ```json
   // 请求  POST https://api.siliconflow.cn/v1/embeddings
   { "model": "BAAI/bge-m3", "input": ["文本1", "文本2"] }

   // 响应
   {
     "object": "list",
     "data": [
       { "object": "embedding", "index": 0, "embedding": [0.012, -0.034, /* ...1024 个... */] }
     ],
     "model": "BAAI/bge-m3",
     "usage": { "prompt_tokens": 42, "total_tokens": 42 }
   }
   ```
2. **为什么批量**：一次请求传多个 `input`，省 HTTP 往返。32 个 chunk 一次请求 vs 32 次请求，延迟差一个数量级。
3. **batch 的真相是 token 预算，不是数量**（重点）：
   - BGE-M3 上下文上限 **8192 token**
   - 中文分片约 600 token，固定 batch 32 → 32 × 600 = **19200 token > 8192，直接 400 报错！**
   - 正确做法：**攒批到 ~6000-7000 token 就发**（留余量），而不是数满 32 个
   - OpenAIEmbeddings 库里的 `batchSize: 32` 也只对短文本成立——手写版本必须按 token 预算分批（这正是 9.3 手写一次的价值）
4. **为什么指数退避重试**：embedding API 限流（429）和超时是常态（低价/免费 API 尤其如此）。策略：
   - 指数退避：第 n 次重试前等 `baseDelay × 2^n`（1s → 2s → 4s → 8s…），加随机抖动（jitter）防"重试风暴"（所有请求同时重试再次撞限流）
   - **能重试**：429、5xx、网络超时（暂时性故障）
   - **不能重试**：400（模型名/参数错）、401（key 错）——重试一万次也是 400，纯浪费
5. **为什么先手写再封装**：库（OpenAIEmbeddings）帮你做了批量、重试、超时——但全是黑盒，出问题不知道在查什么。手写一次（方案 B），协议和重试逻辑刻进脑子；再用库（方案 A）就只是"换实现"。
6. 补进笔记 `docs/learning/embedding-api.md`。

### 验收
- 能画出 /v1/embeddings 的请求/响应 JSON 结构
- 能解释"为什么固定 batch 32 对中文 600-token 分片是错的"，说出你的 token 预算策略
- 能说出哪两类错误不能重试

### 常见坑
- 把 batchSize 当"越大越快"——超模型上下文直接 400，快个寂寞
- 对所有错误重试——400/401 重试 5 次，白等 15 秒
- key 写在代码里——必须走 `.env`，`.env` 不进 git（9.3 验收会查）

---

## 任务 9.3（周末 6h）手写 embedding 客户端 + 批量重试 + 全部嵌入

### 为什么
先手写（方案 B）理解协议，再用库（方案 A）对照——两种实现你都讲得清楚，这是"能讲清楚才算学会"的标准动作。

### 官方链接
- 硅基流动控制台（建 key）：https://cloud.siliconflow.cn
- 硅基流动 Embeddings API：https://docs.siliconflow.cn/cn/api-reference/embeddings/create-embeddings
- @langchain/openai（方案 A 对照）：https://www.npmjs.com/package/@langchain/openai
- tiktoken（tokenCount 精确方案）：https://www.npmjs.com/package/tiktoken

### 怎么做（命令级）

1. **拿 key + 环境变量**：硅基流动控制台 → API 密钥 → 新建（`sk-...`）。`.env` 加：
   ```
   SILICONFLOW_API_KEY=sk-你的key
   ```
   确认 `.gitignore` 里有 `.env`（没有就加——**key 泄露 = 钱包泄露**）。脚本里要读 `.env` 的话装 dotenv（NestJS 项目一般已有）：
   ```bash
   cd apps/server
   pnpm add dotenv
   pnpm add -D tsx   # 没有的话；M0 的 prisma seed 应该已经带 tsx
   ```
2. **手写客户端**（`scripts/embed.ts`，先独立脚本验证协议）：
   ```typescript
   import "dotenv/config";

   const API = "https://api.siliconflow.cn/v1/embeddings";
   const KEY = process.env.SILICONFLOW_API_KEY!;
   const MODEL = "BAAI/bge-m3";

   const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

   async function embedBatch(inputs: string[], attempt = 0): Promise<number[][]> {
     try {
       const res = await fetch(API, {
         method: "POST",
         headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
         body: JSON.stringify({ model: MODEL, input: inputs }),
         signal: AbortSignal.timeout(30_000), // 30s 超时，没有会永久挂着
       });
       if (!res.ok) {
         // 400/401 不可重试，直接抛；429/5xx 走重试
         if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
         throw new Error(`HTTP ${res.status}: ${await res.text()}`);
       }
       const data = await res.json();
       // data 顺序可能乱，按 index 排好
       return (data.data as { index: number; embedding: number[] }[])
         .sort((a, b) => a.index - b.index)
         .map((d) => d.embedding);
     } catch (err) {
       if (attempt >= 5) throw err;                        // 最多 5 次
       const delay = 1000 * 2 ** attempt + Math.random() * 500; // 指数退避 + 抖动
       console.warn(`embed 失败，${delay}ms 后重试（第 ${attempt + 1} 次）: ${(err as Error).message}`);
       await sleep(delay);
       return embedBatch(inputs, attempt + 1);
     }
   }

   // 按 token 预算攒批（真约束是总 token，不是数量）
   async function embedAll(inputs: string[], budget = 6000) {
     const results: number[][] = [];
     let batch: string[] = [], tokens = 0;
     for (const t of inputs) {
       const tk = Math.ceil(t.length / 1.3); // 中文近似估算（第 4 步换成 tiktoken 更准）
       if (tokens + tk > budget && batch.length) {
         results.push(...(await embedBatch(batch)));
         batch = [];
         tokens = 0;
       }
       batch.push(t);
       tokens += tk;
     }
     if (batch.length) results.push(...(await embedBatch(batch)));
     return results;
   }

   const vectors = await embedAll(["你好", "世界" /* ...你的 chunks 内容... */]);
   console.log("条数:", vectors.length, "维度:", vectors[0].length); // 必须 1024
   ```
   先跑通：`pnpm tsx scripts/embed.ts`，确认打印"维度: 1024"。
3. **封装成 service**（`ingestion/embedding.service.ts`）：把 embedAll 搬进去，暴露 `embed(chunks: {content: string}[]): Promise<number[][]>`；顺带加**费用估算**——调用前先打印：
   ```
   预计: N 片 × 平均 M token = X token ≈ ¥(X/1000 × 官网单价)
   ```
   **先估算再调用**——跑 100 篇之前先知道要花多少（分片数 × 平均 token = 总 token，单价以硅基流动官网实时价格为准）。
4. **tokenCount 精确化：tiktoken vs 字符近似，说清取舍**：
   ```typescript
   import { getEncoding } from "tiktoken";
   const enc = getEncoding("cl100k_base");
   const tokens = enc.encode(content).length;
   ```
   - tiktoken 的 `cl100k_base` 是 **GPT 的分词器**；BGE-M3 用的是 XLM-RoBERTa 分词器（SentencePiece，**没有官方 JS 实现**）
   - 所以 tokenCount 无论用哪种都是**近似值**——它的用途只是"预算 / 展示 / 限长"，**不参与检索逻辑**（检索只看 embedding 和 content）
   - 取舍：字符近似（`length / 1.3`）零依赖、够用；tiktoken 更接近真实 token 数、多一个依赖。**推荐：批处理预算用字符近似（快），入库的 tokenCount 列用 tiktoken 算一遍（展示准确）**
5. **接入管道**：`processDocument()` 在分片后嵌入（`ingestion/embedding.service.ts` 就位后）：
   ```typescript
   const chunks = await chunkMarkdown(clean);                      // week-08
   const vectors = await this.embeddingService.embed(chunks);      // 本周新增
   for (const [i, c] of chunks.entries()) {
     console.log(c.headingPath, "→", vectors[i].length, "维");     // 验证全部 1024
   }
   // TODO(week-10): vectors 正式写库（raw SQL）
   ```
   本周目标是把"能嵌入"跑通；**正式入库是 week-10 的事**（要 raw SQL），本周用脚本验证全部 chunks 都能嵌出来即可。
6. **方案 A 对照**（`ingestion/embedding.service.ts` 里留一个对比实现）：
   ```typescript
   import { OpenAIEmbeddings } from "@langchain/openai";
   const embeddings = new OpenAIEmbeddings({
     model: "BAAI/bge-m3",
     apiKey: process.env.SILICONFLOW_API_KEY,
     configuration: { baseURL: "https://api.siliconflow.cn/v1" }, // 新版可能直接支持 baseURL，以类型为准
     batchSize: 32,
     maxRetries: 3,
   });
   ```
   对比两种实现的取舍（写进笔记）：方案 B 你掌控一切（token 预算、错误分类），但要多写 50 行；方案 A 五行使完，但 batch 逻辑是库的默认（固定数量，对中文长分片有坑）。**M2 管道选方案 B**（你已经会了，不依赖黑盒）。

### 验收
- `scripts/embed.ts` 跑通，维度打印 = 1024
- 一篇笔记的全部 chunks 都能嵌入，无 400/超时残留失败（重试日志里没有反复失败）
- 能对照代码讲出：批量怎么攒的（token 预算）、重试什么时候触发、哪类错误不重试
- `.env` 里 key 存在且 `.gitignore` 覆盖

### 常见坑
1. **维度不是 1024**：先打印一条再批量——模型名拼错（如少了 `BAAI/` 前缀）可能拿到别的模型
2. **批量 400 "too many tokens"**：就是 batch 超了 8192——改用 token 预算攒批
3. **重试风暴**：没有抖动时，多个请求同时失败同时重试，再次同时撞限流——加 `Math.random() * 500`
4. **超时没设**：fetch 默认无超时，卡死的请求一直挂着——`AbortSignal.timeout(30_000)`
5. **key 进 git**：`.env` 没 ignore，push 上去 key 就泄露了——立刻轮换 key
6. **单请求限制以官网为准**：模型上下文是 8192，但硅基流动单请求可能有更严格的限制——预算留 30% 余量

---

## 产出物清单（本周）

- [ ] `docs/learning/embedding-vectors.md`（余弦公式 + 手算例子 + 两类模型 + 选型理由）
- [ ] `docs/learning/embedding-api.md`（协议结构 + 批量/重试策略）
- [ ] `scripts/embed.ts`（手写 fetch + 指数退避 + token 预算批量）
- [ ] `ingestion/embedding.service.ts`（封装 + 费用估算打印 + 方案 A 对照）
- [ ] `processDocument()` 接入 embedding（入库留 week-10）
- [ ] tokenCount 用 tiktoken 精确化（chunks 表）

## 复盘问题（周日晚写进 docs/retro/w9.md）

1. 用"方向"讲一遍：为什么语义相近 → 向量夹角小 → 余弦接近 1？公式默写出来了吗？
2. 你的批量策略是什么？固定 batch 32 对中文 600-token 分片为什么危险？
3. 手写 fetch（方案 B）和 OpenAIEmbeddings（方案 A）你选哪个进管道？把取舍讲出来
4. 本次嵌入的费用估算 vs 实际用量差多少？如果一次灌 100 篇，预算多少？
