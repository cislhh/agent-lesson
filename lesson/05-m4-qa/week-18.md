# M4 第 3 周：结构化引用（Zod）+ 前端流式聊天

## 本周目标与验收

- [ ] 目标：回答结束后生成**结构化引用**（citations）并存库；前端能发起流式对话并渲染 markdown + 代码高亮 + 引用角标数据
- [ ] 验收 1：一次问答后，`Message.citations` 里有 `[{chunkId, quote, reason}]` 数据（jsonb）
- [ ] 验收 2：构造一次"模型输出非法 JSON"场景，验证重试逻辑（最多 2 次，错误信息回喂）
- [ ] 验收 3：浏览器里提问，回答逐字渲染，markdown 与代码块正常显示
- [ ] 验收 4：能讲清"为什么两段式"（文本流式 + 回答后结构化引用）及其代价

**任务安排**：工作日隔天 3h → 任务 18.1、18.2；周末 6h → 任务 18.3。

---

## 任务 18.1 Zod 作为 LLM 契约层（工作日约 3h）

### 为什么
LLM 输出是"文本"，不是"数据"。把它当数据用（存库、渲染角标、点击跳转）之前**必须校验**——这就是 PLAN 决策 14 的落地：**Zod = LLM 契约层工具**。关键认知：校验失败的兜底不是"报错"，而是**把错误回喂给模型重试**（模型能"看到"自己错在哪并修正）。

### 官方链接
- Zod：https://zod.dev/
-（复习）DeepSeek 文档中"要求模型输出 JSON"的建议：https://api-docs.deepseek.com/

### 看哪部分
- Zod 基础：`z.object` / `z.string` / `z.array` / `.safeParse` / `z.infer`
- DeepSeek 文档关于 JSON 输出的 prompt 写法（给格式示例 + 只输出 JSON 的指令）

### 怎么学
1. 定义引用 schema（这是本阶段的契约，放 `packages/shared`，前后端共用）：
   ```typescript
   import { z } from 'zod';

   export const CitationSchema = z.object({
     chunkId: z.string(),    // 对应 Chunk.id
     quote: z.string(),      // 引用原文片段（回答里实际用到的那几句）
     reason: z.string(),     // 为什么引它（可选，作溯源解释）
   });

   export const CitationsSchema = z.object({
     citations: z.array(CitationSchema).max(5),  // 最多 5 条，与 top-5 对齐
   });

   export type Citations = z.infer<typeof CitationsSchema>;
   ```
   问自己（写进笔记）：**为什么 max(5)？**（检索只给了 5 条材料，超过 5 条一定是模型编的——数量上限就是第一道防幻觉）
2. 理解 `safeParse` 与 try/catch 的区别：`safeParse` 不抛错，返回 `{ success, data | error }`，适合"校验失败后还要自己处理"的场景
3. 看 DeepSeek 文档的 JSON 输出建议：prompt 里给 JSON 格式示例 + "只输出 JSON，不要其他文字"
4. 写笔记 `docs/learning/zod-llm-contract.md`：
   - 为什么 LLM 输出必须校验（类型安全、防脏数据进库、下游渲染才敢依赖结构）
   - 校验失败为什么要重试、为什么把 zod 错误信息回喂模型（模型看到具体错误能修正输出）
   - 重试上限 2 次的原因（成本/延迟；第 3 次收益趋零，不如降级）
   - **兜底策略**：重试仍失败 → 返回空 citations，回答照常展示（降级不阻断，用户体验优先）

### 怎么做
概念 + schema 代码（`packages/shared` 装 zod：`pnpm add zod`，导出 schema 与类型）。

### 验收
- 能默写 `CitationSchema` 三个字段及各自含义
- 能讲清"校验失败 → 错误回喂 → 重试 ≤2 → 空数组兜底"的完整链路

### 常见坑
- 约束太严（`z.string().min(1)`、`z.enum` 枚举）→ 模型输出稍差就被拒，白重试；引用类字段用基础类型 + 数量上限即可
- 忘了 `.max(5)` → 模型可能输出 12 条引用，其中一半是编的
- 把 Zod 当 DTO 校验用：两者目的不同（DTO 校验**入参**，Zod 校验 **LLM 输出**），M4 只学后者，M6 可选做 DTO 迁移

---

## 任务 18.2 前端流式渲染原理（工作日约 3h）

### 为什么
浏览器端 `EventSource` 只能 GET（且不能带自定义 header），而我们的提问要 POST 带 body——所以用 **fetch POST + ReadableStream** 手动读流。流式渲染的三大件：读流、解析事件、渲染增量。这是坑 #2（JSON 边界）的发生地，也是"前端 AI 全栈"的必修课。

### 官方链接
- MDN ReadableStream：https://developer.mozilla.org/zh-CN/docs/Web/API/ReadableStream
- react-markdown（用 remark-gfm 支持表格/任务列表）：https://github.com/remarkjs/react-markdown
- rehype-highlight（代码高亮，基于 highlight.js）：https://github.com/remarkjs/react-markdown#use-custom-components-syntax-highlight

### 看哪部分
- `ReadableStream.getReader()` / `reader.read()` 循环
- react-markdown 基本用法 + `remarkGfm`
- rehype-highlight 接入方式与主题 CSS（`highlight.js/styles/*.css`）

### 怎么学
1. 在笔记里画出前端读流状态机：
   ```
   idle → connecting(fetch) → reading(逐块) → 事件分发
   每个事件：parse → 按 type 处理（start / delta / end / citations / done / error）
   ```
2. 理解"行缓冲"（**本周最重要的代码概念**）：SSE 事件以 `\n\n` 分隔，但 TCP 分块不可控——必须积累 buffer，按分隔符切，切不完的残片留到下一块。画出"一个事件被拆成两块"的时序图
3. 写笔记 `docs/learning/sse-frontend.md`：
   - 为什么 EventSource 不行（GET-only + header 限制，复习 16.1）
   - fetch POST + ReadableStream 代码骨架（18.3 会用到，先抄进笔记）
   - 行缓冲 + `JSON.parse` 的边界处理
   - react-markdown 为什么能流式渲染（增量拼文本 → setState 重新渲染即可；markdown 解析器对"不完整语法"是容忍的，未闭合的代码块会先当普通文本，闭合后高亮）

### 怎么做
概念任务：笔记 + 状态机图。

### 验收
- 能默写 ReadableStream 读流循环骨架
- 能画出"事件被拆包"时行缓冲如何工作（残片怎么处理）

### 常见坑
- 用 `res.text()` 一次性读 → 拿不到流（必须 `getReader()` 逐块读）
- 行缓冲写错：`JSON.parse` 失败直接 catch 丢弃 → 数据丢失、回答缺字（**必须留残片**）
- 每个 delta 都 setState 整段 markdown → 本阶段量级没问题（拼字符串直接 setState 即可），别提前优化

---

## 任务 18.3（周末 6h）citations 后端 + 前端聊天界面

### 为什么
本周末把"回答"升级成"**可溯源**回答"：后端在流式结束后生成结构化引用（两段式第二段）；前端把聊天界面立起来（消息列表 / 输入 / 流式渲染 / 角标数据就位）。引用侧栏与跳转下周末做。

### 怎么做（命令级）

1. **后端：生成 citations（两段式第二段）** `chat.service.ts`：
   - 流式回答结束后（不打断流），做**第二次非流式调用**，只输出 JSON：
     ```typescript
     const CITATION_PROMPT = `你是一个引用抽取器。根据【资料列表】和【回答】，
     找出回答中实际使用到的资料条目，输出 JSON，格式：
     {"citations":[{"chunkId":"...","quote":"...","reason":"..."}]}
     只输出 JSON，不要其他文字。`;

     async function extractCitations(question: string, answer: string, contextMap: Map<number, string>) {
       const messages = [
         { role: 'system', content: CITATION_PROMPT },
         { role: 'user', content: buildCitationRequest(question, answer, contextMap) },
       ];
       for (let attempt = 0; attempt <= 2; attempt++) {
         const resp = await llm.invoke(messages);
         const text = String(resp.content ?? '');
         try {
           const parsed = CitationsSchema.safeParse(JSON.parse(text));
           if (parsed.success) return parsed.data;      // 成功：返回结构化引用
           // 失败：把 zod 错误信息回喂，让模型修正
           messages.push({ role: 'assistant', content: text });
           messages.push({ role: 'user', content: `输出不符合要求：${JSON.stringify(parsed.error.issues)}。请只输出合法 JSON。` });
         } catch (e) {
           // JSON.parse 本身就抛错（不是合法 JSON）——同样回喂
           messages.push({ role: 'assistant', content: text });
           messages.push({ role: 'user', content: `输出不是合法 JSON：${(e as Error).message}。请只输出合法 JSON。` });
         }
       }
       return { citations: [] };   // 兜底：重试完仍失败 → 空引用，不阻断回答展示
     }
     ```
     `buildCitationRequest` 拼三样东西：**资料列表**（编号 + 内容，用 17.3 的 `contextMap` 保证编号→chunkId 正确）+ **完整回答** + **原问题**。模型据此判断"回答里用了哪些资料"。
   - **保存**：`prisma.message.update` 把 citations 写进 `Message.citations`（jsonb 自动序列化）
2. **事件协议扩展**：流结束后先发 `{type:'citations', citations}` 事件，再发 `{type:'done'}` 收尾。前端顺序：`delta*`（文本渲染完）→ `citations`（角标数据就位）→ `done`。若 citations 生成失败，`citations` 事件带空数组——前端行为一致。
3. **前端：聊天界面骨架**（`apps/web`）：
   - 组件：`ChatPage` / `MessageList` / `MessageItem` / `ChatInput`；状态：`idle | streaming | error`
   - 流式请求（抄进代码的就是 18.2 笔记的骨架）：
     ```typescript
     const res = await fetch('/api/chat/stream', {
       method: 'POST',
       headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
       body: JSON.stringify({ question, conversationId }),
     });
     const reader = res.body!.getReader();
     const decoder = new TextDecoder();
     let buf = '';
     let answer = '';
     while (true) {
       const { done, value } = await reader.read();
       if (done) break;
       buf += decoder.decode(value, { stream: true });
       let sep;
       while ((sep = buf.indexOf('\n\n')) !== -1) {
         const raw = buf.slice(0, sep);
         buf = buf.slice(sep + 2);
         const line = raw.trim();
         if (!line.startsWith('data:')) continue;
         const evt = JSON.parse(line.slice(5).trim());
         if (evt.type === 'delta') { answer += evt.content; setAnswer(answer); }
         else if (evt.type === 'citations') { setCitations(evt.citations); }
         else if (evt.type === 'done') { /* 通知父组件保存完成 */ }
         else if (evt.type === 'error') { setError(evt.message); }
       }
     }
     ```
   - 渲染：安装并接入
     ```bash
     cd apps/web
     pnpm add react-markdown remark-gfm rehype-highlight
     # 引入主题 CSS：import 'highlight.js/styles/github.css';（深色主题可换）
     ```
     ```tsx
     <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
       {answer}
     </ReactMarkdown>
     ```
   - **角标扫描**：渲染前把文本里的 `[n]` 用正则 `/\[\d+\]/` 拆出来，命中处渲染成可点击的角标 `<span className="cite">[1]</span>`（点击行为下周接侧栏，先 `console.log`）；超范围编号（`n > citations.length`）**渲染成普通文本**，这是前端防御（坑 #4）
4. **验证**：
   - 提问 → 逐字渲染 markdown，代码块高亮正常
   - prisma studio 看 `Message.citations` 有数据，与文本 `[n]` 人工核对 2~3 条
   - 制造失败场景验证重试：临时把 CITATION_PROMPT 改坏（如要求输出两段 JSON）→ 观察控制台 attempt 次数与第二次输出
   - 恢复 prompt 后确认正常

### 验收
- 流式 + markdown + 代码高亮正常；`[1][2]` 角标可见（点击暂不做事）
- `Message.citations` 落库，且 chunkId 与文本角标能对上（人工核对）
- 能讲清两段式：为什么引用在流结束后出现、失败如何降级（空数组不阻断）

### 常见坑
- **两段式忘带 `contextMap`** → 模型输出的 chunkId 是编的（来源字段只给了编号+内容，没给 chunkId——映射必须由你的代码提供）
- citations 与文本混在一个大 JSON 里 → 前端解析复杂；保持事件分离：`delta` 只管文本，`citations` 只管引用
- 前端把 citations 只存 React state → 刷新就丢；后端已存 Message，下周末从后端取（本周先落库即可）
- 重试循环写 `while (true)` → 模型持续失败就死循环烧钱；必须 `attempt <= 2`
- 忘给前端发 `citations` 事件（只存库不发）→ 页面角标永远没有数据；存库和发事件都要做

---

## 产出物清单（本周）

- [ ] `docs/learning/zod-llm-contract.md`
- [ ] `docs/learning/sse-frontend.md`（读流状态机 + 行缓冲图）
- [ ] `packages/shared`：`CitationSchema` / `CitationsSchema` + `Citations` 类型
- [ ] chat.service：citations 生成（两段式 + 重试 ≤2 + 兜底）+ `citations` 事件
- [ ] 前端：聊天界面骨架（消息列表 / 输入 / 流式渲染 / 角标扫描 / 代码高亮）

## 复盘问题（周日晚写进 docs/retro/w18.md）

1. 两段式设计的代价（回答结束到引用出现之间的延迟）你实测到了吗？几秒？能接受吗？
2. 引用编号与 citations 的对应，你现在的实现哪里还可能错位？怎么防御？
3. react-markdown 流式渲染时有没有遇到"半个代码块"闪烁？怎么处理的？
4. 校验重试的日志有没有真实触发过？触发时模型的第二次输出改对了吗？
