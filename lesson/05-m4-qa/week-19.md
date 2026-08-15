# M4 第 4 周：引用溯源 UI + 对话历史 + 收尾验收（M4 里程碑验收）

## 本周目标与验收

- [ ] 目标：M4 验收全通——引用可点回原文、刷新能续聊、错误可恢复；Function Calling 埋种子
- [ ] 验收 1：点击 `[1]` 角标打开侧栏：chunk 原文 + 标题路径 + 跳转文档
- [ ] 验收 2：刷新页面进入同一会话继续追问，模型记得上文
- [ ] 验收 3：断网 / 超时 / 后端报错 → 明确错误提示 + 重试可用
- [ ] 验收 4：（可选实验）Function Calling：`search_knowledge` 工具，观察 `tool_calls` 结构
- [ ] 验收 5：端到端验收——线上流式全链路 + 录屏 + M4 复盘

**任务安排**：工作日隔天 3h → 任务 19.1、19.2；周末 6h → 任务 19.3。

---

## 任务 19.1 Function Calling 概念 + 幻觉控制（工作日约 3h）

### 为什么
这是 v1.1 Agent 的种子（PLAN §4b：阶段三 → v1.1 旗舰，v1.0 只在 M4 埋种子）。同时本周要给 M4 的"溯源"一个质量视角：怎么判断引用准不准、回答忠不忠实。理解这两件事，你才算真正"讲清楚"了问答溯源。

### 官方链接
- DeepSeek 文档 Function Calling 章节：https://api-docs.deepseek.com/
- OpenAI function calling 指南（概念通用）：https://platform.openai.com/docs/guides/function-calling
- langchainjs 工具调用：https://js.langchain.com/docs/how_to/tool_calling

### 看哪部分
- Function Calling 的完整循环（4 步）
- `tool_calls` 的 JSON 结构：`id` / `type` / `function.name` / `function.arguments`

### 怎么学
1. 写笔记 `docs/learning/function-calling.md`：
   - 画完整循环图：**① 模型输出 `tool_calls`（声明要调用什么、参数是什么）→ ② 你的代码执行该工具 → ③ 结果作为 `role:'tool'` 消息回传 → ④ 模型基于结果继续回答**
   - **关键认知：模型不会真的执行任何东西**——"调用"只是输出一段结构化声明，执行权永远在你的代码（这是 Agent 安全的第一课）
   - 与 M4 现方案的对比：现在我们是"**代码先检索** → 结果拼进 prompt"（前摄式）；Function Calling 是"**模型自己决定**要检索"（按需式）。两者的分工差异正是 v1.1 要切换的东西
2. 幻觉控制讨论（写进 `docs/learning/faithfulness.md`）：
   - 两个指标：**引用准确率**（引用的 chunk 是否真的支持该结论）、**回答忠实度**（回答是否全部基于引用内容，没有模型自己的发挥）
   - 我们的三层防线（结合 17.1/18.1 复习）：
     1. **范围限制**：检索只给 5 条，prompt 限定编号不超范围 → 模型没有可编的空间
     2. **规则约束**：prompt 第 1~3 条（结论级引用、只引实际使用的、没有就说不知道）
     3. **结构化兜底**：两段式 citations + zod 校验（数量上限、字段类型、重试降级）
   - **人工评估**：M6 会建人工评估集，现在先随手记 10 个问题 + 每题标注"回答是否忠实、引用是否准确"（10 分钟的事，给 M6 攒数据）
3. **可选实验（时间够就做，不够 19.3 补）**：把"知识检索"封装成工具
   - 用 langchainjs 的 `tool` 定义（zod schema 描述参数：`query: string`），把工具传给模型，观察返回的 `tool_calls` 结构长什么样
   - **不实现完整循环**（v1.1 才做）——只观察 + 记录结构到笔记

### 怎么做
概念任务 + 可选实验脚本（`apps/server/scripts/tool-call-test.ts`）。

### 验收
- 能画出 Function Calling 四步循环并解释"执行权在代码"
- 能说出幻觉控制的三层防线，并指出每一层在哪个代码文件/哪条 prompt 规则里

### 常见坑
- 以为模型"调用"了工具 = 模型执行了：**错**，模型只输出声明，执行与结果回传都是你的代码
- 可选实验陷太深：本周只观察 `tool_calls` 结构，**别开始做 Agent 循环**（那是 v1.1 的活，做完 M6 再回头）
- 评估只记"答案对不对"不记"引用准不准"：溯源的价值就在引用层，两个指标分开记

---

## 任务 19.2 对话历史 + 错误处理设计（工作日约 2h）

### 为什么
"刷新后能续聊"是 M4 验收项，也是聊天产品的基本功；错误处理决定用户（你和小圈子）在掉线 / 超时时是"骂街"还是"重试一下"。本周先把两端的设计想清楚，周末实现。

### 官方链接
- MDN AbortController：https://developer.mozilla.org/zh-CN/docs/Web/API/AbortController
-（复习）MDN fetch（signal 选项）：https://developer.mozilla.org/zh-CN/docs/Web/API/Fetch_API

### 看哪部分
- `AbortController` 的 `abort()` 与 `signal`；`fetch(url, { signal })`
- `AbortSignal.timeout(ms)`（现代浏览器的简洁写法）

### 怎么学
1. 设计"最近 N 轮拼接"（写进笔记）：
   - 规则：取最近 **8 条消息**（约 4 轮问答），role 按 USER/ASSISTANT 交替；消息过长按 token 估算截断（1 个中文字 ≈ 1~2 token，先粗估）
   - 拼接成 messages 数组塞进 `askStream`（17.3 第 2 步 d 已留口，本周把"最近 4 轮"换成正式实现）
   - **边界**：第 1 轮没有历史；**历史里 assistant 的 citations 不需要回传**——模型只需要文本上下文，引用结构是展示层数据（回答：回传只会增加 token 和噪音）
2. 设计错误分类表（写进 `docs/design/chat-error-handling.md`，周末实现）：
   | 场景 | 现象 | 处理 |
   |------|------|------|
   | 超时（首字 30s 内没到 / 总时长超限） | 一直转圈 | 前端 AbortController 中断 → 提示"请求超时，请重试" |
   | 网络中断（fetch 抛 TypeError） | 输出停止 | 保留已输出部分，标记"回答可能不完整"，提供重试 |
   | HTTP 4xx/5xx | 收到错误码 | 显示后端 `error` 事件内容（401 → 提示登录过期） |
   | 后端流中断（流结束但没收到 `done`） | 回答戛然而止 | 前端检测"流结束但无 done" → 提示 + 重试 |
   - **重试语义**：同一个 question 重新发（本阶段不做幂等，量级小）
3. 思考两个问题：
   - 为什么"没收到 `done` 就认为失败"是重要的？（`done` 是服务器端的完成契约——只有服务器确认写完才可信）
   - 服务端要不要也做超时？（要：DeepSeek 调用可能挂起，服务端用 `AbortSignal.timeout` 或 `Promise.race` 包一层）

### 怎么做
设计文档（错误分类表 + 超时策略）——先写清楚，周末照做。

### 验收
- 能画出错误分类表并说出每类的用户提示语
- 能解释"最近 N 轮"为什么不回传 citations；能解释服务端也要超时的原因

### 常见坑
- 只做前端超时不做后端 → 后端请求还在跑，重试会重复消耗 token；两端都要超时
- 重试导致重复落库 → 重试前先想清楚"这条消息算新的还是覆盖旧的"（本阶段简单处理：重试失败先删掉未完成的 ASSISTANT 消息再重发）
- 超时时间设太短 → 长回答被前端自己掐断；首字超时（30s）和总时长（如 120s）分开设

---

## 任务 19.3（周末 6h）溯源 UI + 历史 + 错误处理 + 端到端验收

### 为什么
M4 收官周末：把 18.3 的角标点亮（侧栏 + 跳转）、把 19.2 的设计落地，然后完整验收 + 录屏 + 复盘。做完这一步，知识库从"能搜"变成"**能答且能证明答案从哪来**"。

### 怎么做（命令级）

1. **引用侧栏**：
   - 点击消息里的 `[n]` 角标 → 打开右侧抽屉（或弹层）
   - 侧栏内容：`documentTitle` + `headingPath`（如 "安装指南 / 环境要求"）+ chunk 原文（`quote` 片段高亮）+ "跳转文档"按钮
   - 数据来源：`Message.citations`（`chunkId` → 新增后端接口 `GET /chunks/:id` 拿原文，注意 M1 的空间权限 Guard）
   - **跳转文档的降级策略**：v1.0 若还没有文档详情页，先降级为"侧栏完整展示原文 + 复制标题路径"，跳转按钮留到 M5（见待确认项）
2. **对话历史**：
   - 后端：`GET /conversations`（会话列表）、`GET /conversations/:id/messages`（历史消息）
   - 前端：路由带 `conversationId` → 加载历史渲染；刷新后进入同一会话，继续提问走 19.2 的"N 轮拼接"
   - 注意：历史消息渲染时**同样**要解析 `[n]` 角标（复用 18.3 的角标扫描组件）
3. **错误处理落地**：按 19.2 分类表实现；`error` 状态给重试按钮；`done` 契约检测（流结束无 done → 视为失败）
4. **Function Calling 实验收尾**：19.1 没做完就现在做，`tool_calls` 结构截图存 `docs/`
5. **端到端验收（线上）**：
   ```bash
   # 本地构建并部署（沿用 M0 week-03 流程）
   pnpm build:web && scp -r apps/web/dist/* root@<IP>:/var/www/kb/
   # VPS 上重建 API
   cd /opt/kb && git pull && docker compose up -d --build
   ```
   - 线上链路验证：`curl -N https://kb.你的域名.com/api/chat/stream` 流式到达（**这一步直接检验 nginx 缓冲**）
   - 浏览器全流程演示并录屏 `docs/retro/m4-demo.mp4`（macOS：`Shift + Cmd + 5`）
   - 写 M4 复盘 `docs/retro/m4.md`：学到了什么 / 卡在哪 / 下周目标 / 给 PLAN 的反馈（含 M5 前端完善的输入）
6. **讲清楚（对着白板 5 分钟）**：SSE 全链路——
   浏览器 fetch POST → nginx（`proxy_buffering off` + `proxy_read_timeout 300s`）→ NestJS（手写 SSE，`@Res()` + flushHeaders）→ langchainjs ChatOpenAI（baseURL 指向 DeepSeek）→ DeepSeek（`stream: true`）→ delta 逐字回传 → 前端行缓冲解析 → markdown 渲染 + 角标 → 点击角标查 citations → 侧栏 chunk 原文。
   每一跳讲清"为什么没被缓冲"。

### 验收
- 线上演示：提问 → 流式 → `[1][2]` 角标 → 侧栏 chunk 原文 + 标题路径 → 跳转文档
- 刷新续聊（上下文连续）+ 断网错误提示 + 重试可用
- 能完整讲 SSE 全链路（对着白板 5 分钟）
- 录屏 + 复盘进 `docs/retro/`

### 常见坑
- **线上流式卡顿 / 一次出全** → nginx `proxy_buffering` 或 `proxy_read_timeout` 问题，先看 `/var/log/nginx/error.log`
- 侧栏拿不到 chunk 原文 → `GET /chunks/:id` 没写或被 Guard 挡了；先 curl 验证接口再联调
- 跳转文档页不存在 → 别硬做，降级为侧栏完整原文，写进复盘待确认项，排到 M5
- 录屏别最后才录：先录一遍草稿，SSE 断连重连是常见翻车点，失败重录
- 刷新后角标丢了 → 历史消息渲染没复用 citations 数据（Message 里已有，别只信前端 state）

---

## 产出物清单（本周）

- [ ] `docs/learning/function-calling.md`（四步循环图 + 可选实验记录）
- [ ] `docs/learning/faithfulness.md`（引用准确率 / 忠实度 + 三层防线）
- [ ] `docs/design/chat-error-handling.md`（错误分类表 + 超时策略）
- [ ] 前端：引用侧栏 + 跳转（或降级）、对话历史续聊、错误处理与重试
- [ ] 后端：`GET /conversations`、`GET /conversations/:id/messages`、`GET /chunks/:id`
- [ ] 线上部署 + 端到端演示录屏 `docs/retro/m4-demo.mp4`
- [ ] M4 复盘 `docs/retro/m4.md`（含给 PLAN / M5 的输入）

## 复盘问题（周日晚写进 docs/retro/m4.md）

1. 从"能搜"到"能答且能溯源"，这个阶段你最得意的设计决策是什么？（提示：两段式 / 编号映射 / 行缓冲 / 错误分类表，选一个讲透）
2. SSE 全链路现在能讲 5 分钟吗？哪一跳还讲不顺？
3. 幻觉控制的三层防线，线上实测出现过"引用错位"吗？怎么发现的？
4. Function Calling 实验给了你什么直觉？对 v1.1 的 Agent 期待什么？
5. 给 M5（前端完善）留 2~3 条输入：这 4 周里最想打磨的界面 / 交互是什么？
