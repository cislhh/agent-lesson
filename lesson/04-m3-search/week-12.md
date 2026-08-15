# M3 第 12 周：中文分词 + BM25 关键词检索（关键词路先通）

## 本周目标与验收

- [ ] 目标：理解"为什么 Postgres 默认分词器对中文无效"；掌握 BM25 打分直觉；chunks 表落地 `tokens` 列 + tsvector 生成列 + GIN 索引；`keywordSearch` 接口能按中文关键词搜到 chunk
- [ ] 验收 1：psql 里能演示——同一段中文，不加空格时 `to_tsvector` 只产出 1 个 token，加空格后产出多个 token
- [ ] 验收 2：`curl 'http://localhost:3000/api/search/keyword?query=向量&spaceId=<测试空间ID>'` 返回相关 chunks（分数从高到低）
- [ ] 验收 3：能合上文档讲 3 分钟：BM25 为什么比"数词频"强？为什么长文档要惩罚？

**任务安排**：工作日隔天 3h → 任务 12.1（第 1 天就做）、12.2、12.3；周末 6h → 任务 12.4。

> 前置：M2 已完成（chunks 表有 `embedding vector(1024)` + HNSW 索引 + `headingPath`）。M3 的 schema 基于 M2 的 Chunk 模型扩展，**以你 M2 实际实现为准**，本文给出的是标准形态。

---

## 任务 12.1 实验：为什么 Postgres 默认分词器对中文无效（工作日约 1.5h，第 1 天就做）

### 为什么
关键词检索的第一步是"把一句话拆成可匹配的词"。Postgres 自带全文检索（tsvector），但它按**空格和标点**切词——中文没有空格，一整句会被当成一个 token，检索直接失效。这个实验让你亲眼看到问题，理解后面所有方案的动机。

### 官方链接（只看这些部分）
- Postgres 全文检索总览：https://www.postgresql.org/docs/current/textsearch.html （看第 1 节 "What Is a Document?" 和第 3 节 "Text Search Functions" 的 `to_tsvector` 示例）
- tsvector / tsquery 类型：https://www.postgresql.org/docs/current/datatype-textsearch.html （只浏览类型说明）

### 怎么学（动手做，别只看）
1. 进数据库（M0 起的容器还在）：
   ```bash
   docker exec -it pg-kb psql -U kb -d kb
   ```
2. 逐条执行并观察输出：
   ```sql
   -- ① 默认 english 分词器处理中文：整句一个 token
   SELECT to_tsvector('english', '什么是向量数据库');

   -- ② simple 分词器处理"已经分好词"的文本：每个空格分隔的词一个 token
   SELECT to_tsvector('simple', '什么 是 向量 数据库');

   -- ③ 关键：simple 分词器处理"没分词的"中文：还是一个 token！
   SELECT to_tsvector('simple', '什么是向量数据库');
   ```
   ①③ 的输出都是 `'什么是向量数据库':1` 这种单个 token——**这就是"中文检索失效"的根源：词没有被切出来，`@@` 匹配是 token 级精确匹配，不是子串匹配**。
3. 再演示"入库没分词 → 查询搜不到"：
   ```sql
   -- tokens 里是整句（没分词）时，查 '向量' 匹配不到：
   SELECT to_tsvector('simple', '什么是向量数据库') @@ plainto_tsquery('simple', '向量');  -- false
   -- tokens 里已分词时，查 '向量' 命中：
   SELECT to_tsvector('simple', '什么 是 向量 数据库') @@ plainto_tsquery('simple', '向量');  -- true
   ```
4. 把两条命令和输出截图/抄进笔记 `docs/learning/chinese-fulltext.md`。

### 验收
- 能解释：为什么 `to_tsvector('simple', '什么是向量数据库')` 只有一个 token？
- 能解释：为什么 `plainto_tsquery('simple', '向量')` 匹配不上未分词的文本？
- 能说出结论：**中文检索必须在应用层先分词，再把词用空格拼起来喂给 Postgres**。

### 常见坑
- 终端中文乱码 → psql 里先执行 `\encoding UTF8`；确认容器/本地终端都是 UTF-8。
- 别误解为"换个分词配置就能解决"——`english`/`simple` 都按空格切，**换配置解决不了中文不分词**，必须应用层分词。
- `to_tsvector('simple', ...)` 里的 `'simple'` 是"配置"（不做停用词/stemming，纯按空格切）——记住它，week-12.4 建索引要用。

---

## 任务 12.2 概念：BM25 直觉 + 中文分词挑战（工作日约 1.5h）

### 为什么
`ts_rank`/`ts_rank_cd` 只是把 BM25 思想实现出来的打分函数。不懂 BM25 的直觉，你就不知道"为什么搜到的东西排序这么怪"，也调不了参。中文分词挑战则解释"分词为什么不是 `str.split(' ')` 这么简单"。

### 官方链接（只看这些部分）
- BM25（Okapi BM25）：https://en.wikipedia.org/wiki/Okapi_BM25 （读引言 + 公式一节，看懂每个符号的含义即可，**不需要会推导**）
- jieba 分词原理（Python 版，概念通用）：https://github.com/fxsjy/jieba （读 README 的"算法"部分）

### 怎么学
1. **先建立直觉，再碰公式**。BM25 由三股力量组成，逐个问"为什么"：
   - **词频 TF（term frequency）**：一个词在文档里出现得越多越相关。但——纯词频够吗？不够：① "的 / 是 / 了" 这类停用词在所有文档都高频，词频高不代表相关；② 一篇文档重复同一词 50 次和 5 次，相关性不会线性涨 10 倍（词频要"饱和"）。
   - **逆文档频率 IDF（inverse document frequency）**：`log(N / df)`——一个词在越少文档里出现（df 越小），它越有区分度。`pgvector` 这个词只在少数文档出现，搜到它含金量极高；`数据` 遍地都是，区分度低。
   - **文档长度归一化**：一篇 1000 词的文档出现 5 次「向量」，和一篇 100 词的文档出现 5 次「向量」——后者明显更"密集相关"。长文档词频天然偏高，不归一化对短文档不公平。**这就是"为什么长文档要惩罚"**。
2. **BM25 公式的两个参数**（面试常问，记住直觉）：
   - `k1 ≈ 1.2`：控制词频饱和速度。k1 越大，词频带来的收益越不容易饱和（50 次还比 5 次明显更相关）。
   - `b ≈ 0.75`：控制长度惩罚强度。b=0 不惩罚长度，b=1 完全按相对长度惩罚。
3. **中文分词挑战**（写进笔记）：
   - **词典分词**：jieba 基于词典做"最大匹配"（正向/逆向），先把句子切成词典里有的词。
   - **歧义**：`南京市长江大桥` → 词典匹配既可能切 `南京市/长江大桥` 也可能切 `南京市长/江大桥`，需要消歧（jieba 用动态规划选概率最大的切法）。
   - **新词 / OOV（out of vocabulary）**：`内卷`、`大模型` 这类词典里没有的词，靠 **HMM 隐马尔可夫模型**按字组合识别。jieba 默认开启，`cut(text, HMM=true)`。
4. 写笔记 `docs/learning/bm25.md`：三股力量 + 两个参数 + 中文三挑战，各配一句"人话解释"。

### 验收
- 能回答：为什么纯词频不够？（停用词干扰 + 词频不线性）
- 能回答：为什么长文档要惩罚？（词频天然偏高，不归一化不公平）
- 能回答：`南京市长江大桥` 的切分歧义是怎么回事？OOV 靠什么识别？

### 常见坑
- 别陷进 BM25 的数学推导（`tfd` 的分子分母），**能解释每个符号为什么存在就够**——面试问 BM25 问的是直觉。
- 别把"停用词表"当成中文检索的必需品——Postgres 的 `english` 配置自带英文停用词，中文没有对应配置，我们直接用 `simple`（不做停用词），是否加中文停用词表是 v1.1 的调优项。
- 分词结果里会混进标点/空白，后续 tokenize 函数要做过滤（week-12.4 会给）。

---

## 任务 12.3 动手：中文分词选型——nodejieba vs @node-rs/jieba（工作日约 1.5h）

### 为什么
方案定的是"应用层分词 + 空格拼接存 tokens 列"。分词库是本阶段唯一的**原生依赖**，选型错了会卡在安装上。这一任务把两个候选都装上试一遍，亲眼看到"原生依赖的坑"长什么样。

### 官方链接
- `@node-rs/jieba`（推荐，Rust 实现，预编译二进制）：https://github.com/napi-rs/node-rs/tree/main/packages/jieba （README 的 Usage 部分）
- `nodejieba`（C++ 实现，需本地编译）：https://github.com/yanyiwu/nodejieba （README 的 Feature/Usage 部分）
- Node 原生模块背景（遇到报错再看）：https://nodejs.org/api/addons.html

### 怎么学
1. **先讲清两者差异**（写进笔记）：
   - `nodejieba`：C++ 原生模块，npm 安装时用 node-gyp **本地编译**。macOS 需要 Xcode Command Line Tools（`xcode-select --install`），Linux 需要 `python3` + `make` + `g++`。Node 版本升级后 ABI 不匹配还会报 `NODE_MODULE_VERSION` 错误，得重编译。
   - `@node-rs/jieba`：Rust 编写、走 napi-rs 体系，发布时**带上各平台预编译二进制**，安装即用，无编译步骤。API 与 jieba 一致（`load()` + `cut()`）。
   - 结论：**选 `@node-rs/jieba`**。备选 `jieba-wasm`（WASM 版，零原生依赖但性能略差），遇到 `@node-rs/jieba` 装不上再退它。
2. **在 apps/server 里装并测试**：
   ```bash
   cd apps/server
   pnpm add @node-rs/jieba
   ```
3. 写测试脚本 `apps/server/scripts/tokenizer-test.ts`：
   ```typescript
   import { load, cut } from '@node-rs/jieba';

   load(); // 必须调用一次：把默认词典加载进内存

   console.log(cut('什么是向量数据库'));
   console.log(cut('南京市长江大桥'));
   console.log(cut('pgvector 的 HNSW 索引'));
   ```
   运行：
   ```bash
   npx tsx scripts/tokenizer-test.ts
   ```
   预期看到类似：`['什么', '是', '向量', '数据库']`、`['南京市', '长江大桥']`、`['pgvector', ' ', '的', ' ', 'HNSW', ' ', '索引']`。
4. （可选）验证 nodejieba 的编译坑：`pnpm add nodejieba` 装一次，观察安装日志里的编译过程或报错，然后 `pnpm remove nodejieba`——**亲眼见过坑，面试/排错才讲得出**。

### 验收
- `npx tsx scripts/tokenizer-test.ts` 输出正确分词结果
- 能说出：为什么选 `@node-rs/jieba` 而不是 `nodejieba`？（预编译 vs 本地编译）
- 能说出：`load()` 是干嘛的、什么时候调一次？

### 常见坑
- 忘调 `load()` → `cut()` 抛错（词典未加载）。
- `@node-rs/jieba` 在极老 Node 版本装不上 → 检查 `.node-version` 是 20+。
- `cut` 结果里有空格/标点 token → 下一步 tokenize 函数要过滤（`.trim()` + 去纯标点）。
- 版本差异：个别版本 API 名不同（如 `load` 的位置），**以你实际安装版本的 README 为准**，报错就查 README。
- 装不上任何分词库时 → 退路是 `jieba-wasm`，但性能差一截，先别急着退。

---

## 任务 12.4（周末 6h）tokens 列 + 入库分词 + tsvector/GIN + keywordSearch 接口

### 为什么
把前三天的认知落成代码：chunks 表加 `tokens` 列 → 分词进入 M2 入库管道 → Postgres 侧用 tsvector 生成列 + GIN 索引 → 写 `keywordSearch` 查询。这周末跑通"中文关键词 → 相关 chunk"的完整链路。

### 官方链接（只看这些部分）
- Postgres GIN 索引：https://www.postgresql.org/docs/current/gin-intro.html （第 1 节，为什么 GIN 适合全文检索）
- ts_rank / ts_rank_cd 函数：https://www.postgresql.org/docs/current/textsearch-controls.html （"Ranking Search Results" 一节）
- Prisma 迁移：https://www.prisma.io/docs/orm/prisma-migrate/workflows/customizing-migrations （M2 已用过 --create-only 套路，复习）

### 怎么做（命令级）

**第 1 步：schema 加 `tokens` 列**

`apps/server/prisma/schema.prisma` 的 Chunk 模型加一行（保持你 M2 的其他字段不变）：

```prisma
model Chunk {
  // ...你 M2 已有的字段...
  tokens      String   @default("")  // M3：jieba 分词结果，空格分隔（如 "向量 数据库 检索"）
  // ...你 M2 已有的字段（embedding 等）...
}
```

**第 2 步：迁移 + 手写 tsvector 生成列 + GIN 索引（关键套路）**

```bash
cd apps/server
npx prisma migrate dev --create-only --name add_chunk_tokens
```

打开生成的 `prisma/migrations/<时间戳>_add_chunk_tokens/migration.sql`，**在文件末尾追加**：

```sql
-- 生成列：tokens 一更新，tsvector 自动重算（数据库保证同步，应用层永不漏）
ALTER TABLE "Chunk" ADD COLUMN "tokensTsv" tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', "tokens")) STORED;

-- GIN 索引：让 @@ 匹配走索引
CREATE INDEX "idx_chunks_tokens_tsv" ON "Chunk" USING GIN ("tokensTsv");
```

然后应用迁移：

```bash
npx prisma migrate dev
```

> 为什么用生成列而不是查询时 `to_tsvector(...)`：① 查询时现算，索引没法用（表达式索引也行但要在所有查询里写同一表达式）；② 生成列把"分词文本 → tsvector"变成数据库自动行为——**无论应用层哪段代码更新 tokens，tsvector 永远同步**，这正是"tokens 列必须在重建时同步更新"这道坑的根治方案。
> 为什么 `simple` 配置：`simple` 按空格切、不做英文停用词/stemming；中文分词已经在应用层做完了，Postgres 只需要"按空格切"。

**第 3 步：tokenize 工具（入库/查询共用！）**

`apps/server/src/search/tokenizer.ts`：

```typescript
import { load, cut } from '@node-rs/jieba';

load(); // 进程内只加载一次词典（模块顶层执行）

/** 中文分词：入库与查询必须走同一个函数 */
export function tokenize(text: string): string[] {
  return cut(text)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !/^[\s\p{P}\p{S}]+$/u.test(t)); // 去掉空白与纯标点/符号
}
```

**第 4 步：把分词接进 M2 入库管道 + backfill 旧数据**

- 入库管道：在 M2 生成 chunk 的地方（写 content 的同时）写入 `tokens: tokenize(content).join(' ')`。改完**触发一次文档重建**（你 M2 的重建流程）验证新入库数据带 tokens。
- 已有 chunk 的 backfill 脚本 `apps/server/scripts/backfill-tokens.ts`：

```typescript
import { PrismaClient } from '@prisma/client';
import { tokenize } from '../src/search/tokenizer';

const prisma = new PrismaClient();

async function main() {
  const chunks = await prisma.chunk.findMany({ select: { id: true, content: true } });
  console.log(`backfill ${chunks.length} chunks...`);
  let done = 0;
  for (const c of chunks) {
    const tokens = tokenize(c.content).join(' ');
    // 用 raw SQL 更新；生成列 tokensTsv 会自动重算，不用管它
    await prisma.$executeRaw`UPDATE "Chunk" SET "tokens" = ${tokens} WHERE "id" = ${c.id}`;
    if (++done % 200 === 0) console.log(`${done}/${chunks.length}`);
  }
  console.log('done');
}

main().finally(() => prisma.$disconnect());
```

运行：`npx tsx scripts/backfill-tokens.ts`

**第 5 步：keywordSearch + 接口**

`apps/server/src/search/search.service.ts`（先建 `search.module.ts` + `search.controller.ts`，用 `nest g module search` / `nest g controller search` / `nest g service search` 生成）：

```typescript
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service'; // 你 M2 的 PrismaService 路径以实际为准
import { tokenize } from './tokenizer';

export interface KeywordHit {
  chunkId: string;
  documentId: string;
  headingPath: string;
  content: string;
  score: number; // ts_rank_cd 分数，0~1 稠密
}

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async keywordSearch(query: string, spaceId: string, limit = 30): Promise<KeywordHit[]> {
    const tokens = tokenize(query);
    if (tokens.length === 0) return []; // 兜底：query 全是标点/空白 → 关键词路无结果

    const queryText = tokens.join(' '); // 与入库侧同构：空格分隔
    return this.prisma.$queryRaw<KeywordHit[]>`
      SELECT
        "id"              AS "chunkId",
        "documentId",
        "headingPath",
        "content",
        ts_rank_cd("tokensTsv", plainto_tsquery('simple', ${queryText})) AS score
      FROM "Chunk"
      WHERE "spaceId" = ${spaceId}
        AND "tokensTsv" @@ plainto_tsquery('simple', ${queryText})
      ORDER BY score DESC
      LIMIT ${limit}
    `;
  }
}
```

控制器（`GET /api/search/keyword?query=…&spaceId=…`）：

```typescript
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get('keyword')
  keyword(@Query('query') query: string, @Query('spaceId') spaceId: string) {
    return this.search.keywordSearch(query, spaceId);
  }
}
```

> 说明：`plainto_tsquery('simple', '向量 数据库')` = `'向量' & '数据库'`（**AND** 语义，词越多越严格）。`ts_rank_cd` 是"覆盖密度"打分（词在文档里挨得越近分越高），比 `ts_rank` 对紧凑出现更敏感——两个都试过、能讲出区别即可。

**第 6 步：验证**

```bash
pnpm dev:api
# 拿到一个真实业务 chunk 的 spaceId（psql 或 prisma studio 查）
curl 'http://localhost:3000/api/search/keyword?query=向量&spaceId=<spaceId>'
```

### 验收
- `prisma studio` 里 chunk 行能看到非空的 `tokens`（空格分隔的词）
- 库里能看到 `idx_chunks_tokens_tsv` 索引与 `tokensTsv` 生成列：psql 里 `\d "Chunk"` 检查
- curl 关键词检索返回按分数降序的相关 chunks；换一个业务专有名词（如你文档里的特有术语）也能命中
- 能解释：为什么 `tokensTsv` 用生成列？为什么索引是 GIN？`plainto_tsquery` 的 AND 语义会导致什么行为？

### 常见坑
- **入库与查询分词不一致**（本周最大坑）：backfill 用了 `tokenize()`，查询也必须用 `tokenize()`——直接抄第 5 步代码就不会踩。
- **旧数据没 backfill** → 搜不到：`tokens` 是空字符串，tsvector 也是空的。先跑 backfill 再测。
- **生成列不能手动写入**：手写 SQL 往 `tokensTsv` 插值会报 `cannot insert a non-DEFAULT value`——正常，别写它。
- `plainto_tsquery` 是 AND：query 词一多（比如 5 个词）结果急剧变少，甚至空——这是预期行为；调 topK 或后续用 `websearch_to_tsquery`（OR 更宽松）是调优项。
- 中文分词把专有名词切碎（如 `HNSW` 变 `HNSW`/`索引`）→ 别慌，向量路（week-13）会补召回。
- `$queryRaw` 的列别名映射：Prisma raw 查询返回的字段名 = SQL 里的别名（`AS "chunkId"`），类型对不上就 `.map()` 转一下。

---

## 产出物清单（本周）

- [ ] `docs/learning/chinese-fulltext.md`（psql 实验输出 + 结论）
- [ ] `docs/learning/bm25.md`（三股力量 + k1/b 参数 + 中文三挑战）
- [ ] `apps/server/scripts/tokenizer-test.ts`（可选保留，作为分词演示）
- [ ] `apps/server/src/search/tokenizer.ts`（入库/查询共用）
- [ ] schema 加 `tokens` 列 + 迁移（含 `tokensTsv` 生成列 + GIN 索引）
- [ ] `apps/server/scripts/backfill-tokens.ts` + 已执行（旧 chunk 全部有 tokens）
- [ ] M2 入库管道接入分词（新入库 chunk 自动带 tokens）
- [ ] `SearchModule` + `keywordSearch` + `GET /api/search/keyword`
- [ ] 已提交 git，commit 信息清晰

## 复盘问题（周日晚写进 docs/retro/w12.md）

1. 用一句话回答："为什么 Postgres 默认分词器对中文无效？" 能对着 psql 输出讲出来吗？
2. BM25 三股力量里，哪一股最难讲顺？重新讲一遍。
3. 生成列 vs 应用层同步更新 tsvector，你理解为什么选生成列了吗？如果 M2 已经建了表达式索引，怎么取舍？
4. 分词测试时有没有遇到切分很怪的业务词？记下来，下周向量路能不能补上？
