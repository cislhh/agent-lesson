# M2 第 8 周：清洗与分片（全项目最重要的概念）

## 本周目标与验收

- [ ] 目标：理解"为什么分片、分多大、重叠多少"；实现清洗管线 + 标题感知两层分片；真实笔记切出带 headingPath 的分片并落库（暂不嵌入）
- [ ] 验收 1：上传一篇 `docs/learning/` 里的真实笔记，`Chunk` 表出现 N 条记录，`headingPath` 形如 `安装指南/环境要求`，`position` 从 0 连续，`embedding` 为 NULL
- [ ] 验收 2：打印分片预览（每片开头 50 字符 + headingPath），肉眼确认"切得合理、没有切烂"
- [ ] 验收 3：合上文档能讲清三个为什么（为什么分片 / 为什么 500-800 token / 为什么重叠 10-15%）

**任务安排**：工作日隔天 3h → 任务 8.1、8.2；周末 6h → 任务 8.3。

---

## 任务 8.1 概念：为什么分片 + chunk 大小与重叠窗口（工作日约 1.5h）

### 为什么
这是 RAG 检索质量的地基，也是面试必问。分片策略决定检索命中率——**切错了，后面 M3 检索、M4 问答全部白做**。langchain 官方文档把它放在 how-to 第一位不是没有原因的。

### 官方链接
- langchain 文本切分概念页：https://js.langchain.com/docs/concepts/text_splitters
- BGE-M3 模型卡（看"输入长度上限"）：https://huggingface.co/BAAI/bge-m3

### 看哪部分
- 概念页：只看 "Why split" 和 "Chunk size / overlap" 两节，其余跳过
- BGE-M3：只记一个数——最长输入 8192 token

### 怎么学
1. **为什么不能整篇 embedding**，两个原因都要能讲：
   - **模型输入限制**：embedding 模型是"窗口"不是"不限量"。BGE-M3 最长 8192 token——3000 字笔记约 3000 token 没超，1 万字长文就超了，直接 400。
   - **检索粒度（更本质）**：用户问"环境变量怎么配"，如果整篇笔记只有一个向量，检索返回的是"整篇笔记"，你还得在几千字里翻答案。分片后返回的是"环境要求"那一小段——**检索的单位必须接近答案的单位**。
2. **为什么 500-800 token**：
   - 太大（2000+）：检索粒度粗、容易超模型限制、向量被长文稀释——一段里讲 5 件事，向量方向是 5 件事的平均，跟哪件事都不够近
   - 太小（<100）：语义不完整（"price"和"price is high because…"含义不同）、分片数量爆炸、embedding 费用和存储都涨
   - 500-800 token ≈ 中文 500-800 字，是一段完整论述的常见长度
3. **为什么重叠 10-15%**：切分可能切在段落中间，把一句完整的话从中间截断——两片各含半句，语义都残缺（这就是"语义断裂"）。重叠窗口 = 上一片结尾的 10-15% 再带进下一片开头，**边界上下文被重复保存**：无论检索命中边界哪一侧，答案都完整。
4. 写进笔记 `docs/learning/chunking.md`，配一张手绘示意图（正文 → 切分线 → 重叠区）。

### 验收
- 能回答："为什么不是整篇嵌入？"（输入限制 + 检索粒度，两个都要说）
- 能回答："为什么不是 50 token 一片？"（语义不完整 + 数量爆炸）
- 能回答："重叠窗口解决什么问题？"（切在段落中间的语义断裂，边界上下文）

### 常见坑
- 把"token"和"字符"混为一谈——本周先理解概念，8.2/8.3 处理换算（Recursive 的 chunkSize 单位是字符！）
- 以为重叠越多越好——重叠 30%+ 意味着同一内容被重复嵌入 3 次，检索结果里全是重复内容，费用也涨

---

## 任务 8.2 概念：MarkdownHeaderTextSplitter 与 RecursiveCharacterTextSplitter（工作日约 1.5h）

### 为什么
你的语料是 Markdown——它有结构（标题层级），不用白不用。按标题切 = 每个分片自带"上下文路径"（headingPath）：检索命中后，M4 能告诉用户"答案来自《安装指南/环境要求》"，还能做引用跳转。

### 官方链接
- MarkdownHeaderTextSplitter（本阶段核心文档）：https://js.langchain.com/docs/how_to/markdown_header_metadata_splitter
- RecursiveCharacterTextSplitter：https://js.langchain.com/docs/how_to/recursive_text_splitter
- 包地址（langchainjs 0.3+ 起拆包，分片器独立成包）：https://www.npmjs.com/package/@langchain/textsplitters

### 看哪部分
- Markdown 文档：看"使用方式"和"输出结构"——**JS 版 `splitText` 返回的不是标准 Document**，先看懂它返回什么
- Recursive 文档：看 `chunkSize` / `chunkOverlap` / `separators` 三个参数的作用

### 怎么学
1. 先跑一个最小实验，亲眼确认返回结构（本周最重要的动作）：
   ```typescript
   // scripts/splitter-probe.ts
   import { MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

   const md = `# 安装指南

   ## 环境要求

   需要 Node 20+ 和 pnpm。

   ## 快速开始

   pnpm install && pnpm dev。`;

   const header = new MarkdownHeaderTextSplitter({
     headersToSplitOn: [["#", "H1"], ["##", "H2"], ["###", "H3"]],
   });
   const out = await header.splitText(md);
   console.log(JSON.stringify(out, null, 2)); // ← 先打印看结构！
   ```
2. 回答两个问题（写进 `docs/learning/chunking.md`）：
   - `headersToSplitOn` 里 `["#", "H1"]` 是什么意思？（匹配 `^#\s` 开头的标题行，归入名为 H1 的层级）
   - **为什么需要两层切分**？（MarkdownHeader 只按标题切，标题下的正文可能很长——一个 3000 字的章节，还得按字符再切）
3. 理解 `separators` 顺序为什么重要：Recursive 按 `["\n\n", "\n", " ", ""]` 的顺序找分隔点——优先在段落边界切（`\n\n`），没有才退到行、词、字符。**顺序错了，切点质量直线下降**。

### 验收
- 跑通了 probe 脚本，能说出 `splitText` 的返回结构（`pageContent` + `metadata` 各是什么）
- 能画出两层切分的流程：全文 → 按标题分块 → 超长块按字符再切 → 每片带 headingPath

### 常见坑
- **JS 版 `splitText` 返回的是 `{ type, metadata, pageContent }` 对象数组，不是 `Document[]`**——直接塞给 `splitDocuments` 会报错，要先 `map` 成 `{ pageContent, metadata }`（8.3 给完整代码）
- 记错 separators 顺序——`["", " ", "\n"]` 会先在字符边界切，段落全被切烂
- 中文笔记没分段（全是长段落）时 Recursive 只能在"字符"层切——所以**清洗时保证空行分隔段落**很重要（8.3 讲）

---

## 任务 8.3（周末 6h）清洗管线 + 两层分片落地

### 为什么
把概念变成真实数据。本周产出"切好的分片"——week-09 一嵌完就能查。

### 官方链接
- @langchain/textsplitters 包：https://www.npmjs.com/package/@langchain/textsplitters

### 怎么做（命令级）

1. **安装**：
   ```bash
   cd apps/server
   pnpm add @langchain/textsplitters
   ```
2. **清洗函数**（`ingestion/clean.ts`，分片前必须先清洗）：
   ```typescript
   export function cleanContent(raw: string): string {
     return raw
       .replace(/\r\n/g, "\n")      // 统一换行符：Windows 的 \r\n → \n
       .replace(/\r/g, "\n")        // 旧 Mac 的 \r
       .replace(/\n{3,}/g, "\n\n")  // 压缩连续空行（≥3 个 \n 合并成 1 个空行）
       .trim();
   }
   ```
   **为什么清洗在分片前**：Recursive 的 separators 靠 `\n\n` 找段落边界；文件如果是 `\r\n` 或连续空行，边界检测就乱了，可能整篇切不开或切得七零八落。**脏文本进，脏分片出**。
3. **两层分片**（`ingestion/chunker.ts`）：
   ```typescript
   import { MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

   const headerSplitter = new MarkdownHeaderTextSplitter({
     headersToSplitOn: [["#", "H1"], ["##", "H2"], ["###", "H3"], ["####", "H4"]],
   });

   const charSplitter = new RecursiveCharacterTextSplitter({
     chunkSize: 800,    // 目标 500-800 token（单位换算见下）
     chunkOverlap: 100, // 800 的 12.5% ≈ 重叠 10-15%
     separators: ["\n\n", "\n", " ", ""],
   });

   export async function chunkMarkdown(cleanMd: string) {
     const headerParts = await headerSplitter.splitText(cleanMd); // 第一层：按标题切
     const chunks = await charSplitter.createDocuments(
       headerParts.map((p) => p.pageContent),
       headerParts.map((p) => p.metadata), // metadata 会复制到每个子分片 → headingPath 不会丢
     );
     return chunks.map((doc, i) => ({
       position: i,
       headingPath: buildHeadingPath(doc.metadata),
       content: doc.pageContent,
     }));
   }

   function buildHeadingPath(meta: Record<string, string>): string {
     // meta 形如 { H1: "# 安装指南", H2: "## 环境要求" }（键名以你 probe 打印的结构为准）
     return ["H1", "H2", "H3", "H4"]
       .filter((k) => meta[k])
       .map((k) => meta[k].replace(/^#+\s*/, "").trim())
       .join("/");
   }
   ```
   **chunkSize 单位换算（必须讲清楚）**：Recursive 的 `chunkSize` 单位是**字符**，不是 token。目标"500-800 token"要换算：
   - 中文笔记：约 1 汉字 ≈ 1~1.3 token → 800 字符 ≈ 600-800 token ✔
   - 英文/代码：约 4 字符 ≈ 1 token → 800 字符 ≈ 200 token，偏小 → 英文多的语料可提到 1200-1600
   - 要精确控制可以换 `lengthFunction` 用 tiktoken 数 token（week-09 讲），**先字符近似跑通，再优化**
4. **tokenCount（本周先用字符近似，week-09 讲 tiktoken 取舍）**：
   ```typescript
   const tokenCount = Math.ceil(chunk.content.length / 1.3); // 中文近似：1 字 ≈ 1~1.3 token
   ```
5. **接进管道**：替换 week-07 的 `processDocument()` 桩，加入清洗 + 分片 + 入库：
   ```typescript
   // processDocument 内，置 PROCESSING 之后：
   const doc = await this.prisma.document.findUnique({ where: { id: documentId } });
   const clean = cleanContent(doc!.content);
   const chunks = await chunkMarkdown(clean);
   // 先删旧分片（幂等/重建时用，本周就养成习惯）
   await this.prisma.chunk.deleteMany({ where: { documentId } });
   // 普通 API 建分片（本周 embedding 是 NULL，可以走普通 API；week-10 起必须 raw SQL）
   await this.prisma.chunk.createMany({
     data: chunks.map((c) => ({
       documentId,
       spaceId: doc!.spaceId,
       content: c.content,
       headingPath: c.headingPath,
       position: c.position,
       tokenCount: Math.ceil(c.content.length / 1.3),
     })),
   });
   // ... 置 INDEXED（week-09 把 embedding 插到这里）
   ```
6. **分片预览脚本**（`scripts/preview-chunks.ts`）：按文档 id 查 chunks，打印前 20 片的 `position` + `headingPath` + `content.slice(0, 50)`，肉眼检查。
7. **用真实笔记验收**：上传 2-3 篇 `docs/learning/` 里的笔记（PLAN §1 决策 16：平台自举，学习笔记即平台语料，零同步成本）。

### 验收
- 真实笔记 → `Chunk` 表出现 N 条记录，`embedding` 全为 NULL，`position` 从 0 连续
- 预览脚本输出：`headingPath` 形如 `安装指南/环境要求`；每片开头 50 字符读起来是完整的句子开头
- 能回答："你的 chunkSize 为什么设 800？重叠 100 字符是多少百分比？"

### 常见坑
1. **切不开 / 整篇一个 chunk**：多半是换行符问题（\r\n）或全文没有空行分段——先跑 cleanContent 再分片
2. **`createDocuments` 报错**：headerParts 是 `{type, metadata, pageContent}` 不是 Document，必须 map 成 `{ pageContent, metadata }` 传入
3. **headingPath 全空**：`metadata` 的键名跟 `headersToSplitOn` 里你起的名字有关，先 `console.log` 打印再写 `buildHeadingPath`
4. **中文乱切**：中文没有空格分词，Recursive 在中文里会退到"字符"层切——**保证段落间有空行（\n\n）是第一道防线**
5. **代码块被从中间切开**：Recursive 不感知代码块，长代码块会被切断——v1.0 先接受（笔记里代码块不多），v1.1 优化；不要为了这个提前上复杂 splitter
6. **createMany 数据量**：一篇笔记几十到几百片，createMany 没问题；上万片才需要分批（week-10 的 raw SQL 会顺带解决）

---

## 产出物清单（本周）

- [ ] `docs/learning/chunking.md`（三个为什么 + 单位换算 + 两层切分图）
- [ ] `ingestion/clean.ts` + `ingestion/chunker.ts`
- [ ] `processDocument()` 接入清洗分片（embedding 仍 NULL）
- [ ] `scripts/preview-chunks.ts` 分片预览
- [ ] ≥2 篇 `docs/learning/` 真实笔记上传入库（自举开始）
- [ ] 分片预览输出截图/记录（存 docs/retro/）

## 复盘问题（周日晚写进 docs/retro/w8.md）

1. 用一句话解释"重叠窗口为什么能救语义断裂"？
2. 你的 chunkSize=800 是"字符"还是"token"？中文和英文笔记的换算差多少？
3. 上传的笔记切出几片？headingPath 最深几层？预览里有没有切烂的片？
4. 如果把清洗函数去掉，分片会变成什么样？动手试一次再还原——实证"清洗必须在分片前"。
