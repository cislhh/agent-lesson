# M5 第 21 周：问答界面打磨 + 健壮性 + v1.0-beta 内测

## 本周目标与验收

- [ ] 目标：问答界面打磨（Markdown + 代码高亮、引用角标侧栏、三态、移动端）；健壮性四件套落地；发布 v1.0-beta 给内测
- [ ] 验收 1：问答正文 Markdown 渲染正确，代码块高亮，含表格的回答在手机宽度下不横向溢出
- [ ] 验收 2：点击回答中的 [n] 角标 → 打开侧栏/抽屉显示该引用原文片段
- [ ] 验收 3：空态（无对话引导）/ 加载态（流式 + 骨架）/ 错误态（信息 + 重试）三态齐全且能逐一演示
- [ ] 验收 4：快速连发 3 条消息，只有最后一条的结果被展示（旧响应作废，不串台）
- [ ] 验收 5：组件抛错显示错误 UI 不白屏；token 过期自动跳登录
- [ ] 验收 6：2-3 个邀请码已发出并记录；`docs/retro/beta-feedback.md` 收集到 ≥3 条真实反馈并分类；`docs/retro/beta-guide.md` 使用说明自测通过
- [ ] 验收 7：无痕窗口 + 新邮箱完整走通「注册 → 建空间 → 上传 → 问答 → 看引用」，录屏存 `docs/retro/m5-demo.mp4`

**任务安排**：工作日隔天 3h → 21.1（Markdown 渲染，约 3h，**第 1 天就做**）、21.2（引用角标 + 三态，约 2.5h）、21.3（健壮性，约 2.5h）；周末 6h → 21.4（邀请码 + 发布，约 1.5h）、21.5（反馈表 + 使用说明，约 1.5h）、21.6（端到端验收 + 复盘，约 3h）。

---

## 任务 21.1 Markdown 渲染 + 代码高亮（工作日约 3h，第 1 天就做）

### 为什么
M4 的回答如果还是纯文本/简单分段，引用格式、代码块、表格都难看。问答正文要按 Markdown 渲染、代码要高亮——内测用户大概率会贴代码片段来问。

### 官方链接
- react-markdown：https://github.com/remarkjs/react-markdown
- remark-gfm（表格/删除线/任务列表）：https://github.com/remarkjs/remark-gfm
- rehype-highlight（highlight.js 高亮）：https://github.com/rehypejs/rehype-highlight

### 怎么做（命令级）

1. **安装**：
   ```bash
   cd apps/web
   pnpm add react-markdown remark-gfm rehype-highlight
   ```
2. **写 `MarkdownMessage` 组件**（回答与文档正文复用）：
   ```tsx
   import ReactMarkdown from 'react-markdown'
   import remarkGfm from 'remark-gfm'
   import rehypeHighlight from 'rehype-highlight'
   import 'highlight.js/styles/github.css'   // 选一个你顺眼的主题

   export function MarkdownMessage({ content }: { content: string }) {
     return (
       <div className="markdown-body overflow-x-auto">
         <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
           {content}
         </ReactMarkdown>
       </div>
     )
   }
   ```
3. **写 `.markdown-body` 样式**：标题/列表/引用块/代码块间距——手写 30 行，或引入 `@tailwindcss/typography` 的 `prose`，**二选一，别两个都上**。
4. **表格溢出（移动端关键）**：给 table 容器滚动：
   ```css
   .markdown-body table { display: block; overflow-x: auto; white-space: nowrap; }
   ```
   （外层 `overflow-x-auto` + 表格 nowrap，手机上表格才不会把页面撑爆）
5. **接进问答**：回答**流式结束后**把完整文本交给 MarkdownMessage；流式中间态继续用纯文本。react-markdown 对半截 Markdown 也能渲染，但代码块未闭合时高亮会乱，所以"流结束再切渲染"更稳。

### 验收
- 回答里出现标题/列表/表格/代码块，渲染与高亮正确
- DevTools 手机模式（或真机）下，含表格的回答页面不横向溢出
- 流式过程中不白屏不报错

### 常见坑
- **raw HTML 默认不渲染**：react-markdown 默认忽略 HTML——这是安全特性（防 XSS），**不要**为了渲染 HTML 去开 rehype-raw，v1.0 不需要
- **代码块语言**：rehype-highlight 对没标语言的代码块自动检测可能失败；回答里的代码块 LLM 一般会带语言标注，别强求
- **Tailwind preflight 重置标题样式**：preflight 会把 h1/h2 字号清掉，手写 .markdown-body 时要自己补标题字号，别奇怪"为什么标题不大"

---

## 任务 21.2 引用角标侧栏 + 三态（工作日约 2.5h）

### 为什么
M4 已把引用做成"标号 → 原文片段"，M5 把它做成内测用户能用的交互：点 [n] 看原文，而不是读一行 JSON。同时把对话页三态补全——内测用户对"空页面"和"卡住"的容忍度是零。

### 怎么做

1. **角标渲染**：把回答里的引用标号 `[1]`、`[2]` 渲染成可点击元素（Badge/Button 样式）。做法取决于 M4 的引用格式：
   - 若标号嵌在正文中 → 用 `ReactMarkdown components={{ a: CitationLink }}` 覆盖链接渲染
   - 若引用在回答末尾的"引用：1. xxx"列表 → 渲染成可点列表
   点击后把对应引用 id 写入 `useState`，驱动侧栏。
2. **侧栏（shadcn Sheet）**：点 [n] → 打开 `<Sheet>`（桌面靠右侧栏，移动端自动全屏抽屉）显示引用原文片段 + "在文档中查看"（跳转到该文档/锚点）：
   ```bash
   pnpm dlx shadcn@latest add sheet
   ```
3. **三态（对话页）**：
   - **空态**：无对话时显示引导区（2-3 个示例问题，点击直接提问）
   - **加载态**：流式渲染（M4 已有）+ 光标闪烁；首 token 到达前显示骨架（Skeleton 组件）
   - **错误态**：请求失败显示错误信息 + "重试"按钮（重发上一条问题）
4. **移动端**：输入框固定底部、适配键盘弹出（safe-area-inset）；聊天气泡响应式。

### 验收
- 点击 [n] 打开侧栏看到原文片段；关闭后可再开；无引用时侧栏显示"无引用"空态
- 三态逐一演示：清空对话=空态；提问=加载态；停掉后端提问=错误态 + 重试成功
- 手机模式完整走一遍：提问 → 点引用 → 看原文

### 常见坑
- **引用数据缺失**：某条回答没有引用时给"无引用"空态，别渲染空 Sheet
- **侧栏放长原文**：原文可能很长，Sheet 内部要滚动 + 默认截断（200 字）+ 展开全文
- **与流式状态耦合**：引用侧栏打开时新消息来了——推荐"开始新提问时关闭侧栏"，把决策写死在代码里，别时开时关

---

## 任务 21.3 健壮性：错误边界 + 流式竞态 + 401 联动验证（工作日约 2.5h）

### 为什么
内测用户会乱点。组件抛错白屏、快速连发消息结果串台、token 过期卡死在页面——这三类问题任何一个都会让内测第一天翻车。

### 官方链接
- React 错误边界：https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary
- react-error-boundary：https://github.com/bvaughn/react-error-boundary
- AbortController：https://developer.mozilla.org/en-US/docs/Web/API/AbortController

### 怎么做

1. **错误边界**（React 19 仍用 class 组件或社区库，选库省事）：
   ```bash
   pnpm add react-error-boundary
   ```
   全局包一层 + 路由级各包一层（管理台、问答页），Fallback 显示"出错了" + 刷新按钮：
   ```tsx
   <ErrorBoundary fallback={<ErrorFallback />}>
     <Outlet />
   </ErrorBoundary>
   ```
   **注意边界**：错误边界只捕获渲染期错误；事件处理器/异步回调里的错误要自己 try/catch + 错误态。
2. **流式竞态**：快速连发时旧请求的流必须作废，两招齐用：
   - **AbortController**：每条消息一个 controller，发新消息时 `prevController.abort()`
   - **请求序号**：`const seqRef = useRef(0); const mySeq = ++seqRef.current;` 流式回调里 `if (mySeq !== seqRef.current) return` —— 防止旧流的 setState 覆盖新结果
   - **EventSource 检查**：如果 M4 用的是 EventSource，注意它**不支持 AbortController**。两个选择：① 迁移到 `fetch` + `ReadableStream` 读流（signal 生效，SSE 接口按 text/event-stream 解析即可）；② 连发时手动 `eventSource.close()` + 序号保护。**推荐迁移到 fetch 流式**，一次把竞态问题解决干净。
3. **401 联动验证**：20.2 的 api client 已处理 401 → 清会话跳登录。本周只验证闭环：改坏 token → 任意操作 → 跳 /login → 重新登录后正常。
4. **流式中断处理**：mid-stream 断开（网络抖动）→ 显示"连接中断，可重试"，不静默吞掉。

### 验收
- 在组件里故意 `throw new Error('x')` → 显示错误 UI，不白屏
- 连发 3 条消息（不等上一条结束）→ 只有最后一条的回答被渲染
- 改坏 token → 自动跳 /login；重新登录后流程正常
- 停掉后端再提问 → 错误态 + 重试；重启后端点重试 → 成功

### 常见坑
- **EventSource 不能 abort**：这是最大的坑。先检查 M4 实现，若是 EventSource，本周迁到 fetch 流式（或 close + 序号保护），否则竞态堵不干净
- **错误边界救不了异步**：fetch 失败、promise 里抛错，错误边界都不管——必须 try/catch + 错误态
- **setState on unmounted**：abort 后组件可能已卸载；用请求序号判断是正解，别依赖 React 的静默容忍
- **竞态语义**："快速连发时旧回答作废、只显示最新"是产品决策——写进复盘，内测用户问起来能答

---

## 任务 21.4（周末）生成邀请码 + 发布 v1.0-beta（约 1.5h）

### 为什么
M1 的邀请码注册机制建好了，M5 用它放小圈子进来。v1.0 不做公开注册（PLAN 决策 6），邀请码是唯一进门方式。

### 怎么做
1. **生成 2-3 个邀请码**：用 M1 的方式（后端接口或管理脚本）；确保每个码一次性、可追溯。
2. **部署 v1.0-beta 到 VPS**（按 M0 的 nginx 静态托管路径）：
   ```bash
   cd apps/web && pnpm build:web
   # 把 dist 产物推到 VPS，nginx 指向新目录（按 M0 部署步骤执行）
   ```
3. **发码**：微信/邮件发给小圈子，附线上 URL + 使用说明；在 `docs/retro/beta-feedback.md` 头部记录发放（邀请码、发给谁、日期、是否已注册）。
4. **自测**：用全新邮箱（无痕窗口）走一遍注册——**别让内测用户当第一个踩坑的人**。

### 验收
- 每个邀请码能且只能注册一次；注册后能正常建空间
- 线上 https://kb.你的域名.com 是 v1.0-beta 前端，核心流程可走通

### 常见坑
- **发了码但注册不了**：先自测（无痕 + 新邮箱）；常见原因：CORS 没配线上域名、https 页面调 http API 被浏览器拦（混合内容）
- **记录缺失**：谁领了哪个码不记，后面发重/溯源困难——反馈表头部就是发放记录区

---

## 任务 21.5（周末）反馈收集表 + 3 分钟使用说明（约 1.5h）

### 为什么
内测的价值在反馈。不给模板，用户只会说"不好用"；给了模板，才有可分类、可行动的反馈。

### 怎么做

1. **建 `docs/retro/beta-feedback.md`**（模板落库）：
   ```markdown
   # v1.0-beta 内测反馈

   ## 发放记录
   | 邀请码 | 发给谁 | 发出日期 | 是否已注册 |

   ## 反馈条目（每条一行，编号递增）

   ### 反馈 1
   - 使用场景：在什么情况下用了它（如：查历史决策文档）
   - 卡点：哪里卡住了 / 找不到入口 / 流程不顺
   - 检索质量：问的问题 + 期望答案 + 实际答案 + 引用是否相关
   - 崩溃：是否白屏 / 报错，复现步骤
   - 提交通道：微信群接龙 / 在线表单（固定一个入口，别散）

   ## 待修清单（按反馈分类归集：功能 / 检索 / 体验 / 崩溃）
   ```
2. **建 `docs/retro/beta-guide.md`**（3 分钟使用说明，发出去前自己照着走一遍）：
   - 第 1 步：用邀请码注册（URL + 邀请码占位）
   - 第 2 步：建空间，命名如"团队知识库"
   - 第 3 步：上传 Markdown 文档（支持多选拖拽），**等状态变绿（READY）才能提问**
   - 第 4 步：提问，回答里的 [1][2] 可点开看原文
   - 第 5 步：遇到问题，按反馈表模板回给我
3. **定收集机制**：微信群接龙 or 在线表单，一个入口；截止本周末收集 ≥3 条真实反馈（不满足就主动约人试用并记录）。

### 验收
- 使用说明自己照着走一遍零卡顿（有截图更好）
- 反馈表模板落地、通道已开
- ≥3 条真实反馈已收集并初分类（功能 / 检索 / 体验 / 崩溃）

### 常见坑
- **"等状态变绿"没说清**：上传是异步的，用户传完就问会得到空结果——这是内测最常见的误解，使用说明必须写
- **反馈散落**：微信一句、邮件一句、口头一句 → 全部要求按模板填，宁可少而结构

---

## 任务 21.6（周末）v1.0-beta 端到端验收 + 复盘（约 3h）

### 怎么做
1. **全流程走查（无痕窗口 + 新邮箱，模拟真实用户）**：
   邀请码注册 → 建空间 → 上传 2-3 篇真实 MD（docs/ 下的笔记，正好当自举语料）→ 等待 READY → 提问 → 点 [n] 看引用 → 手机浏览器再走一遍
2. **对照阶段 README 验收标准逐条打勾**：不过的记进 `docs/retro/beta-feedback.md` 的"待修"区
3. **录屏**：`docs/retro/m5-demo.mp4`（约 2 分钟：全流程 + 引用侧栏 + 手机模式）
4. **复盘**：`docs/retro/m5.md`（学到了什么 / 卡在哪 / 内测反馈初分类 / 下一步 v1.1 排期）

## 产出物清单（本周）

- [ ] apps/web：MarkdownMessage 组件（react-markdown + remark-gfm + rehype-highlight）
- [ ] apps/web：引用角标 + Sheet 侧栏、三态、移动端适配
- [ ] apps/web：ErrorBoundary（全局 + 路由级）、流式竞态处理（AbortController + 请求序号）、EventSource→fetch 流式迁移（如 M4 用了 EventSource）
- [ ] 线上 v1.0-beta 部署（https://kb.你的域名.com）
- [ ] `docs/retro/beta-feedback.md`（含发放记录 + ≥3 条真实反馈）
- [ ] `docs/retro/beta-guide.md`（3 分钟使用说明）
- [ ] `docs/retro/m5-demo.mp4` + `docs/retro/m5.md`
- [ ] 全部提交 git

## 复盘问题（周日晚写进 docs/retro/w21.md）

1. 三态里哪个最难做对？错误态的重试语义想清楚了吗（重发上一条 vs 重试当前流）？
2. 流式竞态最后用的什么方案（fetch abort / EventSource close / 请求序号）？为什么不选另外两个？
3. 内测反馈里，检索质量类反馈占比多少？这些是不是 week-20 的分片预览能提前发现的？
4. v1.0-beta 交付了——决策 15 的边界守住了吗？哪些明确留给 v1.1（作品级打磨）？
