# M4 问答溯源（第 16-19 周）—— 让知识库开口说话：流式问答 + 引用溯源

> 前置：M3 已验收——`SearchService` 能对任意问题返回 top-5 chunks（含 `chunkId / content / headingPath / documentTitle / documentId`，字段名以你的 M3 实际返回为准）；DeepSeek 官方 API key 已配置在 `apps/server/.env`（`DEEPSEEK_API_KEY`）。

## 本阶段目标

做完 M4，你将得到：

1. **流式问答**：浏览器打字提问，答案像 ChatGPT 一样逐字流出来。SSE 全链路：浏览器 → nginx（`proxy_buffering off`）→ NestJS（手写 SSE）→ DeepSeek（`stream: true`），每一跳都"到达即转发、不缓冲"
2. **引用溯源**：答案带 `[1][2]` 角标，点击打开侧栏看到 chunk 原文 + 标题路径 + 跳转文档——回答的每一句话都能证明"从哪来"
3. **对话历史**：Conversation/Message 落库（`Message.citations` jsonb），刷新页面能续聊，上下文连续
4. **Agent 种子**：Function Calling 概念 + 可选实验（把知识检索封装成 tool 观察 `tool_calls` 结构），v1.1 才完整实现

你将学会（每个都能讲清楚）：SSE 协议与全链路、DeepSeek API（messages/stream/temperature/thinking_mode）、Prompt 工程（引用约束/上下文拼装/安全底线）、Zod 作为 LLM 契约层（校验 + 失败重试）、幻觉控制、Function Calling 概念。对应 PLAN §4b：**阶段一（Prompt / LLM API / Function Calling）+ 课程第 3 章（可信问答）**，决策 14（Zod = LLM 契约层工具）在本阶段落地。

## 时长与预算

4 周 × 13.5h ≈ **54h**。工作日隔天 3h 做概念任务（16.1/16.2、17.1/17.2、18.1/18.2、19.1/19.2），周末 6h 做整块开发（16.3、17.3、18.3、19.3）。

API 成本：DeepSeek 官方 API 定价按 token 计（每百万 token 约几元量级），本阶段以调试为主，**4 周总消耗预计 < ¥20**；写代码阶段用 `deepseek-v4-flash`（默认）足够，`v4-pro` 留给线上演示或复杂问题。

## 验收标准（M4 结束必须能演示）

- [ ] 线上 https://kb.你的域名.com 打开问答页，提问后答案**逐字流式**出现（不是转圈后一次性出全）
- [ ] 答案中引用带 `[1][2]` 角标，点击打开侧栏：显示 chunk 原文 + 标题路径，能跳转到文档
- [ ] 刷新页面进入同一会话，能继续追问，模型记得上文
- [ ] 断网 / 超时 / 后端报错场景有明确错误提示，重试可用
- [ ] 能对着白板讲清 SSE 全链路：浏览器 fetch POST → nginx（proxy_buffering off）→ NestJS（手写 SSE）→ DeepSeek（stream: true），并解释每一跳为什么没被缓冲
- [ ] 录屏存 `docs/retro/m4-demo.mp4`，M4 复盘写进 `docs/retro/m4.md`

## 学习点清单（概念任务，验收 = 能讲清楚）

| 概念 | 验收问题 |
|------|----------|
| SSE 协议 | 事件格式 `data: xxx\n\n` 为什么必须有空行？SSE 是单向的吗？为什么本项目不能用浏览器 EventSource（GET-only、不能带自定义 header）？ |
| DeepSeek API | messages 数组结构？`stream: true` 时响应长什么样（delta 怎么拼成完整回答、`[DONE]` 什么作用）？temperature 0.2 和 1.0 的差别？thinking_mode 是什么、为什么 RAG 问答用 non-thinking？ |
| Prompt 工程 | 系统提示词里"引用规则"和"忽略资料中的指令"各防什么？上下文拼装的三要素（文档标题 / headingPath / chunk 内容）为什么缺一不可？ |
| Zod 契约层 | 为什么 LLM 输出必须校验？校验失败为什么要重试、为什么把 zod 错误信息回喂模型？重试上限为什么是 2 次？ |
| 两段式设计 | 为什么"文本流式"和"结构化引用"分成两段？代价是什么（回答结束到引用出现的延迟）？什么时候可以接受？ |
| 幻觉控制 | 引用编号与 citations 数组怎么保证对得上？"回答必须基于引用内容"靠哪三层防线约束？ |
| Function Calling | tool_calls 完整流程（模型输出声明 → 代码执行 → 结果回传 → 模型继续）？"执行权在代码"是什么意思？ |
| 对话历史与错误处理 | "最近 N 轮拼接"怎么拼、为什么不回传 citations？超时/中断/无 done 三种失败怎么区分和提示？ |

## 每周概览

| 周 | 主题 | 主要产出 | 文档 |
|----|------|----------|------|
| 16 | SSE + DeepSeek 手写调通 | SSE/DeepSeek API 概念笔记、Node 流式脚本、NestJS 手写 SSE 端点、nginx 缓冲验证 | week-16.md |
| 17 | Prompt 工程 + 后端问答服务 | Prompt/langchainjs 笔记、chat 模块（检索→拼装→流式→落库）、认识 @Sse() 限制 | week-17.md |
| 18 | 结构化引用 + 前端流式 | Zod 契约层笔记、两段式 citations 后端（重试 ≤2）、前端聊天界面（流式渲染 + markdown） | week-18.md |
| 19 | 溯源 UI + 历史 + 收尾验收 | 引用侧栏 + 跳转、对话历史、错误处理、Function Calling 实验、端到端验收 | week-19.md |

## 产出物清单

- `docs/learning/sse-basics.md`、`deepseek-api.md`、`prompt-engineering.md`、`langchainjs-chat.md`、`zod-llm-contract.md`、`sse-frontend.md`、`function-calling.md`
- `docs/design/chat-error-handling.md`（错误分类表）
- 代码：chat 模块（手写 SSE 端点 + askStream 五步 + citations 生成 + Message 落库）、前端问答页（流式渲染 + 引用侧栏 + 历史续聊）
- `packages/shared`：`CitationSchema` / `CitationsSchema`（zod）+ 类型
- `Message.citations` 真实数据（jsonb，prisma studio 可见）
- `docs/retro/m4-demo.mp4` + `docs/retro/m4.md`（+ 每周 `w16~w19.md`）

## 常见总坑（先看再开工）

1. **nginx 缓冲**：`proxy_buffering` 没关 → 答案"转圈半天一次性出全"。M0 已在 nginx 配置预埋 `proxy_buffering off;`（注释写着"SSE 流式响应必需，M4 会用到"），**本周先用 `curl -N` 实测线上是否生效**；另外 `proxy_read_timeout` 默认 60s，长回答会被 504 截断，调大到 300s
2. **流式 JSON 边界**：一个 SSE 事件可能被拆在两个 TCP 包里 → 前端必须"行缓冲 + 按 `\n\n` 切分"，`JSON.parse` 失败不能直接丢弃，要把残片留到下一块
3. **EventSource 的坑**：GET-only + 不能带 Authorization 自定义头 → 本项目用 fetch POST + `ReadableStream`，别浪费时间适配 EventSource
4. **引用编号与 chunk 错位**：模型可能输出 `[5]` 但 citations 只有 3 条，或编号张冠李戴 → 三层防线：prompt 强约束（编号不超资料数）+ 两段式（编号即数组下标，映射在后端生成）+ 前端防御性渲染（超范围角标不渲染）
5. **thinking_mode 与流式组合**：开启思考时流式响应格式会变（delta 里多出思考过程字段）→ 本阶段默认 `"thinking_mode": "non-thinking"`，先认识两种格式，后端转发时**统一转成自己的事件协议**，别把原始 chunk 直接透传给前端
6. **长回答被 504 / 连接被掐**：nginx `proxy_read_timeout` + 前端 AbortController 超时要同时做，只做一端用户都会"卡死"
7. **两段式延迟被误判为故障**：回答结束后还要等一次 citations 调用（几秒内）——前端要在这期间给"正在整理引用…"的反馈，否则用户以为卡了
