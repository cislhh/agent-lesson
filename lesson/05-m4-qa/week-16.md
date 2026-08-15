# M4 第 1 周：SSE 协议 + DeepSeek API 手写调通（2026-11 起）

## 本周目标与验收

- [ ] 目标：把"流式"这个核心能力从协议层到 API 层全部**手写**调通——本周不碰任何 LLM 框架封装
- [ ] 验收 1：Node 脚本用原生 fetch 流式调用 DeepSeek，控制台逐字输出，能处理 `[DONE]`
- [ ] 验收 2：NestJS 手写 SSE 端点，`curl -N` 看到 `data:` 事件逐条到达（不是一次性）
- [ ] 验收 3：能画出 SSE 事件格式（`data:` + 空行）并解释为什么必须有空行
- [ ] 验收 4：能讲清 thinking_mode 开 / 关对流式响应格式的影响

**任务安排**：工作日隔天 3h → 任务 16.1、16.2；周末 6h → 任务 16.3。

---

## 任务 16.1 SSE 协议（工作日约 3h）

### 为什么
"流式问答"的全部技术难点都集中在 SSE 这一层。它只是 HTTP 之上一个简单约定，但几乎每一跳（nginx、Node、浏览器）都有"默认缓冲"的行为要绕开。先把协议本身抠透，后面每行代码你都能讲清"为什么要这样写"。

### 官方链接
- MDN Server-sent events（中文）：https://developer.mozilla.org/zh-CN/docs/Web/API/Server-sent_events
- MDN 事件流格式（Event stream format，英文，必读）：https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events#event_stream_format
- WHATWG SSE 规范（可选，翻一下结构即可）：https://html.spec.whatwg.org/multipage/server-sent-events.html

### 看哪部分
- 事件流格式：字段 `data:` / `event:` / `id:` / `retry:`，以及**事件之间的空行分隔**（`\n\n`）
- 浏览器 API：`EventSource` 的 `onmessage` / `onerror` / `onopen`
- 明确"单向"的含义：连接建立后只有服务器能写，客户端想发数据只能另开请求

### 怎么学
1. 用记事本手动构造一个 SSE 响应体，标出每个事件、每个空行：
   ```
   data: {"type":"start"}

   data: {"type":"delta","content":"你"}

   data: {"type":"delta","content":"好"}

   data: [DONE]

   ```
   数一下：每条 `data:` 后面必须跟一个空行（`\n\n`）才算一个事件结束；最后一行也要空行收尾。
2. 读 MDN 的 EventSource 部分，回答三个问题：
   - EventSource 是不是只能 GET？→ 是，且不能设置自定义请求头（Authorization 只能走 cookie 或 query 参数）
   - 断线后浏览器会怎样？→ 自动重连（可用 `retry:` 字段控制间隔），`onerror` 触发
   - 响应必须是什么 Content-Type？→ `text/event-stream`
3. 写笔记 `docs/learning/sse-basics.md`，必须覆盖：
   - 事件格式：`data: <内容>\n\n`，字段与空行；`event:` 自定义事件类型
   - SSE 是"HTTP 长连接上的单向推送"，不是 WebSocket（双向、独立协议）
   - EventSource 三个限制：GET-only、不能带自定义 header、自动重连行为
   - 为什么"流式"必须绕过缓冲：HTTP 本身支持分块传输，但 nginx / Node `res` / 客户端库都可能攒满再吐，SSE 要求"到达即转发"

### 怎么做
纯概念任务：读文档 → 手写报文 → 写笔记 → 合上文档自测。

### 验收
- 手写一个含 3 个事件的 SSE 报文，能指出每个空行在哪、为什么
- 能说出 EventSource 不能用于本项目 POST 提问的三个原因

### 常见坑
- **把 SSE 和 WebSocket 混为一谈**：SSE 单向、基于 HTTP；WebSocket 双向、独立协议。本项目只需要服务器→浏览器单向推送，SSE 更简单，不需要 WebSocket
- 以为 `data:` 后面必须跟 JSON：内容可以是任意文本，JSON 只是我们约定用它传结构化数据
- 以为事件之间用换行分隔就够了：必须是**空行**（两个 `\n`），只有一个 `\n` 会被解析器当成同一事件的一部分

---

## 任务 16.2 DeepSeek API（工作日约 3h）

### 为什么
生成模型是本阶段的主角。DeepSeek 官方 API 是 **OpenAI 兼容**的——学会它，等于学会一整套生态，以后任何 OpenAI 兼容厂商（硅基流动等）的文档你都能秒懂。本周只学"协议"：messages、stream、temperature、thinking_mode；下周才进 Prompt 设计。

### 官方链接
- DeepSeek 官方文档（总入口）：https://api-docs.deepseek.com/
- 必看章节：
  - 模型列表（Models）：`deepseek-v4-flash`（默认）/ `deepseek-v4-pro`（可配），1M 上下文 + thinking_mode
  - API Reference → Create Chat Completion：messages、stream、temperature、thinking_mode 各参数
  - 流式输出（Streaming）小节
- 控制台（充值 / 建 key）：https://platform.deepseek.com/

### 看哪部分
- messages 数组格式：`[{ role: 'system' | 'user' | 'assistant', content }]`
- `stream: true` 的响应结构：SSE 风格 `data: {...}` 行，`choices[0].delta.content` 是增量，最后一行 `data: [DONE]`
- 端点：`https://api.deepseek.com`（OpenAI 兼容，路径 `/chat/completions`，官方也接受 `/v1` 前缀，两种都行）
- 参数含义：temperature（越低越确定）、thinking_mode（`non-thinking` 关闭思考链 → 更低延迟）

### 怎么学
1. 先看文档的 Streaming 小节，抄下响应 chunk 的结构（`delta` 里有哪些字段、`finish_reason` 何时出现）
2. 用官方 curl 示例先跑通**非流式**（不传 `stream`），看完整 JSON 长什么样（`choices[0].message.content` 是完整回答）
3. 再跑流式，对比两种响应：流式 = 完整 JSON 被切成多个 delta，拼起来 = 完整回答
4. 写笔记 `docs/learning/deepseek-api.md`：
   - 端点 / 模型 / 鉴权（`Authorization: Bearer <key>`）
   - messages 数组结构与三个 role 的用途（system 放提示词、user 放问题、assistant 放历史回答）
   - 流式响应：每行 `data:` + `choices[0].delta.content` 拼接 = 完整回答；`finish_reason: 'stop'` 表示结束；`data: [DONE]` 收尾
   - **temperature 0.2~0.3 对 RAG 问答的意义**：低温度 = 更确定、更忠实于资料、少编造；高温度适合创意生成，但引用型问答会"发挥"。RAG 问答固定低温度
   - **thinking_mode: 'non-thinking' 是什么、为什么本阶段用它**：检索已经替模型备好了答案材料，不需要它再"思考"一遍；关闭思考 → 首字延迟更低、更便宜。注意：开启时流式响应格式会变（delta 里多出思考过程字段，如 reasoning 相关字段），16.3 会实测两种格式

### 怎么做
今天只读文档 + 写笔记；实际调通在任务 16.3（周末）。

### 验收
- 能默写 messages 数组结构
- 能画出流式响应的 chunk 序列：`data: {delta.content:"你"}` → … → `data: {finish_reason:"stop"}` → `data: [DONE]`
- 能解释：为什么 RAG 问答要用低 temperature；为什么本阶段用 non-thinking

### 常见坑
- **用错端点**：Chat Completions 走 `/chat/completions`；Embeddings 走 `/embeddings`。DeepSeek 官方没有 embedding 接口（PLAN 决策 10 已确认），本项目 embedding/rerank 在硅基流动，DeepSeek 只负责生成
- 以为 `stream` 和 `thinking_mode` 互斥：不互斥，但组合时响应格式不同（坑 #5，16.3 实测）
- **key 泄漏**：`DEEPSEEK_API_KEY` 只放 `.env`（已 gitignore），绝不写进代码或 git

---

## 任务 16.3（周末 6h）手写调通：Node 流式脚本 + NestJS 手写 SSE

### 为什么
这是全阶段最重要的一次"手写"。亲手用 fetch 把 DeepSeek 流式调通，你才能真正理解 delta 拼接、`[DONE]`、流边界；亲手用 `res.write` 把 SSE 吐出去，你才懂为什么框架封装省事但你要留一手。这周不引入任何 LLM 框架。

### 怎么做（命令级）

1. **环境确认**：`apps/server/.env` 里已有 `DEEPSEEK_API_KEY`（platform.deepseek.com 创建，充值 ¥10 起步）。没有就先补。
2. **Playground：非流式先调通**：
   ```bash
   curl https://api.deepseek.com/chat/completions \
     -H "Content-Type: application/json" \
     -H "Authorization: Bearer $DEEPSEEK_API_KEY" \
     -d '{
       "model": "deepseek-v4-flash",
       "messages": [{"role": "user", "content": "用一句话解释 RAG"}],
       "temperature": 0.3,
       "thinking_mode": "non-thinking"
     }'
   ```
   观察返回 JSON：`choices[0].message.content` 是完整回答。**这是流式之前的基线**，出问题先在这里排查。
3. **流式脚本** `apps/server/scripts/deepseek-stream.ts`（Node 原生 fetch，Node 20 自带）：
   ```typescript
   const res = await fetch('https://api.deepseek.com/chat/completions', {
     method: 'POST',
     headers: {
       'Content-Type': 'application/json',
       Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
     },
     body: JSON.stringify({
       model: 'deepseek-v4-flash',
       messages: [{ role: 'user', content: '用一句话解释 RAG' }],
       stream: true,
       temperature: 0.3,
       thinking_mode: 'non-thinking',
     }),
   });

   const reader = res.body!.getReader();
   const decoder = new TextDecoder();
   let buf = '';
   while (true) {
     const { done, value } = await reader.read();
     if (done) break;
     buf += decoder.decode(value, { stream: true });  // 注意 { stream: true }：多字节 UTF-8 跨包不烂字
     // 行缓冲：SSE 事件以 \n\n 分隔，但 TCP 分块不可控，必须攒着切
     let sep;
     while ((sep = buf.indexOf('\n\n')) !== -1) {
       const raw = buf.slice(0, sep);
       buf = buf.slice(sep + 2);
       const line = raw.trim();
       if (!line.startsWith('data:')) continue;
       const payload = line.slice(5).trim();
       if (payload === '[DONE]') { console.log('\n[完成]'); continue; }
       const json = JSON.parse(payload);
       const delta = json.choices?.[0]?.delta?.content ?? '';
       process.stdout.write(delta);
     }
   }
   ```
   运行 `npx tsx scripts/deepseek-stream.ts`，应看到**逐字**输出后打印 `[完成]`。
   ⚠️ **关键调试点**：把内层 `while` 的行缓冲逻辑注释掉、改成对每个 chunk 直接 `JSON.parse`，再跑一次——大概率报错或丢字。这就是"流式分块解析 JSON 边界"问题的现场（坑 #2）。
4. **思考模式对比（半小时内做完）**：把脚本里的 `thinking_mode` 改成 `"thinking"`（或删除该字段）再跑一次，对比 delta 结构：开启思考时增量里会多出思考过程字段（回答内容字段可能延迟出现）。**记下两种格式的差异写进 16.2 的笔记**——这是坑 #5 的第一手资料。
5. **NestJS 手写 SSE 端点**（chat 模块）：
   ```typescript
   // chat.controller.ts
   @Post('stream')
   async stream(@Res() res: Response) {
     res.setHeader('Content-Type', 'text/event-stream');
     res.setHeader('Cache-Control', 'no-cache, no-transform');
     res.setHeader('Connection', 'keep-alive');
     res.flushHeaders();   // 关键：把 header 立刻发出去，否则客户端一直等
     res.write(`data: ${JSON.stringify({ type: 'start' })}\n\n`);
     res.write(`data: ${JSON.stringify({ type: 'ping', at: Date.now() })}\n\n`);
     setTimeout(() => {
       res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
       res.end();
     }, 3000);
   }
   ```
   说明：用 `@Res()` 时 NestJS 不再接管响应，整个响应由你控制——这正是"手写 SSE"的姿势（`@Sse()` 装饰器的限制下周再对比）。
   验证：
   ```bash
   curl -N http://localhost:3000/chat/stream
   ```
   `-N` = 禁用 curl 缓冲。应立刻看到 `start`，3 秒后看到 `done`（而不是 3 秒后一起出现）。
6. **把 3 和 5 接起来（强烈建议，时间紧可放 17.3）**：controller 里调 DeepSeek 流式，把每个 delta 用 SSE 事件转发出去（`{type:'delta', content}`），curl 看到模型输出逐字到达。这就是"全链路"的最小版本。
7. **验证线上 nginx 配置（重要！）**：SSH 到 VPS，检查 `/etc/nginx/sites-available/kb` 里 `/api/` location 是否有 `proxy_buffering off;`（M0 已预埋，注释写着"SSE 流式响应必需"）。没有就补上，并顺手把 `proxy_read_timeout` 设为 `300s`（默认 60s，长回答会被 504 截断）：
   ```nginx
   location /api/ {
       proxy_pass http://127.0.0.1:3000/;
       proxy_set_header Host $host;
       proxy_buffering off;        # SSE 必需
       proxy_read_timeout 300s;    # 长回答不被掐断
   }
   ```
   `nginx -t` 通过后 `systemctl reload nginx`。

### 验收
- 流式脚本逐字输出并打印 `[完成]`
- `curl -N http://localhost:3000/chat/stream` 看到 `data:` 事件逐条到达（不是一次性）
- 能讲清：为什么要 `res.flushHeaders()`？为什么 curl 要 `-N`？nginx 为什么必须 `proxy_buffering off`？
- 笔记里有两张图/两段记录：non-thinking 与 thinking 两种流式响应格式的差异

### 常见坑
- `res.body.getReader()` 需要 Node 18+（项目 Node 20，没问题；老教程用 `node-fetch` 的 `res.body` 是 Node 流，API 不同）
- 忘 `flushHeaders` → header 一直不发，客户端挂起等待
- `decoder.decode(value)` 忘传 `{ stream: true }` → 中文跨包时最后一个字变乱码（`�`）
- `JSON.parse` 抛错 → 说明一个事件被截断，bug 在你的行缓冲逻辑——回 16.2 笔记看 chunk 序列再想一遍，别用 try/catch 掩盖
- 线上 curl 测试被 nginx 挡了认证（401）→ 先带 `Authorization` header；或临时在本地跑通后再上线上

---

## 产出物清单（本周）

- [ ] `docs/learning/sse-basics.md`
- [ ] `docs/learning/deepseek-api.md`（含 thinking 两种流式格式对比记录）
- [ ] `apps/server/scripts/deepseek-stream.ts`（流式脚本，留作调试工具）
- [ ] chat 模块手写 SSE 端点（`/chat/stream`，含 delta 转发最小版）
- [ ] VPS nginx 配置确认 `proxy_buffering off` + `proxy_read_timeout 300s`，已 reload

## 复盘问题（周日晚写进 docs/retro/w16.md）

1. 用 3 分钟讲一遍：一次流式回答从 DeepSeek 到浏览器，要经过哪些"默认缓冲点"？每个点怎么绕开的？
2. delta 拼接和 `[DONE]` 处理，合上文档能写出来吗？
3. thinking_mode 开 / 关的响应格式差异，真的理解了吗？有没有记录对比？
4. 下周要把检索结果拼进 prompt——你打算怎么把 top-5 chunk 的编号和回答里的引用编号对应起来？
