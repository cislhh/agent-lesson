# M5 前端完善（第 20-21 周）—— 管理台 + 问答打磨 + v1.0-beta 内测

## 本阶段定位（先读这段）

- 前端是你的**存量优势**：本阶段不是"学前端"，是"工程打磨"——把 M1-M4 已经能跑的功能做成**能交给小圈子用**的界面。概念任务少而精，工程任务全部具体到页面/命令/验收。
- 按决策 15，M5 压缩为 2 周（原 4 周）。**作品级打磨（动效、设计系统、极致体验）明确留给 v1.1 后，用内测反馈驱动**——别在这里启动"再打磨一个月"模式，范围失控是 M5 最大的风险。
- 一句话目标：**M5 结束时，v1.0-beta 交付小圈子内测**，完整走通"注册 → 建空间 → 上传 → 问答 → 看引用"。

## 本阶段目标

做完 M5，你将得到：
1. **管理台四个页面**：空间管理（创建/改名/成员/角色切换/移除成员）、文档列表（状态徽章/失败原因/重试）、分片预览（chunks + headingPath，调试检索质量用）、上传页打磨（拖拽/多文件/进度）
2. **问答界面打磨**：Markdown 渲染 + 代码高亮、引用角标 [n] 点击开侧栏看原文、空态/加载态/错误态三态齐全、移动端可用
3. **数据层重构**：TanStack Query 统一 server state（缓存/重试/轮询/乐观更新），移除 M2 的 setInterval 轮询；全局状态只用 zustand 或 Context（**禁 redux**，讲清取舍）
4. **健壮性四件套**：ErrorBoundary（错误不白屏）、流式竞态处理（连发消息旧响应作废）、401 拦截跳登录（与 M1 衔接）、请求超时与重试
5. **小圈子内测闭环**：2-3 个邀请码 + 反馈收集表 + 3 分钟使用说明 + ≥3 条真实反馈并分类

## 时长与预算

2 周 × 13.5h ≈ **27h**。工作日隔天 3h 做工程任务（本阶段概念任务只留 2 个：状态管理取舍、TanStack Query 核心机制，其余时间直接写代码）；周末 6h 做整块开发（管理台页面、内测发布）。时间弹性见各周文档任务标注。

## 验收标准（M5 结束必须能演示）

- [ ] v1.0-beta 线上可访问；完整走通「注册（邀请码）→ 建空间 → 上传 Markdown → 问答 → 点击 [n] 看引用原文」全流程
- [ ] 管理台四页面可用：空间创建/改名/成员列表/角色切换/移除成员；文档列表状态徽章 + 失败原因 + 重试；分片预览看 chunks 与 headingPath；上传支持拖拽 + 多文件 + 进度
- [ ] 问答界面：Markdown + 代码高亮渲染；点 [n] 开侧栏显示原文；空/加载/错误三态齐全；手机浏览器可用（表格不横向溢出）
- [ ] 健壮性：组件抛错显示错误 UI 不白屏；快速连发消息旧响应作废；token 过期自动跳登录；请求超时自动重试
- [ ] 代码仓库：全库无 setInterval 业务轮询残留；无 redux 依赖；shadcn 组件按需引入（组件源码在 `components/ui/`）
- [ ] 内测：2-3 个邀请码已生成并发出；`docs/retro/beta-feedback.md` 收集到 ≥3 条真实反馈并分类；`docs/retro/beta-guide.md` 使用说明自己照着走一遍零卡顿
- [ ] 录屏存 `docs/retro/m5-demo.mp4`；M5 复盘写进 `docs/retro/m5.md`

## 工程点清单（本阶段要过的工程点，验收 = 能演示/能讲清）

| 工程点 | 验收问题 |
|--------|----------|
| TanStack Query | server state 全部走 useQuery/useMutation？M2 的 setInterval 轮询删干净了吗？乐观更新 onError 会回滚吗？Query key 是层级设计吗？ |
| 状态管理 | 全局状态（当前用户/当前空间/主题）放哪了？为什么不用 redux（能讲 3 分钟）？server state 和 client state 的边界划清了吗？ |
| shadcn/ui + Tailwind | React 19 兼容确认过吗（peerDependencies）？组件按需 add 吗（无整包引入）？ |
| 管理台 | 空间/成员/文档/分片/上传五个管理能力都有吗？角色权限是按后端 Guard 为准（前端隐藏只是体验）吗？ |
| 问答打磨 | 引用角标 [n] 可点击？侧栏显示原文？三态齐全？手机能完整提问看引用？ |
| 健壮性 | 错误边界兜住渲染错误？连发消息竞态处理（作废旧响应）？401 跳登录？超时重试？ |
| 内测 | 邀请码发出且记录在案？反馈表模板可用？使用说明写了并自测过？ |

## 每周概览

| 周 | 主题 | 主要产出 | 文档 |
|----|------|----------|------|
| 20 | 数据层重构 + 管理台 | Tailwind/shadcn 基建；TanStack Query + API client（401/超时/重试）；zustand 决策落地；空间管理/文档列表/分片预览/上传四页面 | week-20.md |
| 21 | 问答打磨 + 健壮性 + 内测 | Markdown + 代码高亮；引用角标侧栏；三态；ErrorBoundary/流式竞态；邀请码 + 反馈表 + 使用说明；v1.0-beta 端到端验收与发布 | week-21.md |

## 产出物清单

- 代码：`apps/web` 管理台四页面、问答界面打磨、数据层重构（`src/lib/api.ts`、`src/stores/auth.ts`、Query 封装）
- `docs/design/state-management.md`（状态管理取舍决策记录，week-20）
- `docs/learning/tanstack-query-notes.md`（week-20 产出，**记得入库当平台语料**——自举闭环，PLAN 决策 16）
- `docs/retro/beta-feedback.md`（内测反馈收集表，含发放记录，week-21）
- `docs/retro/beta-guide.md`（3 分钟使用说明，week-21）
- `docs/retro/m5-demo.mp4` + `docs/retro/m5.md`（验收录屏 + 里程碑复盘）

## 常见总坑（先看再开工）

1. **React 19 与 shadcn/ui 兼容**：shadcn 组件依赖 radix-ui，radix 必须支持 React 19（peerDependencies 含 `^19`）。init/add 报 peer 冲突时先 `pnpm why react` 查依赖树，升级 radix 包，**别用 `--force` 硬装**。
2. **SSE 流式渲染竞态**：快速连发消息时旧响应覆盖新响应。用 AbortController + 请求序号作废旧流——本阶段最容易被漏的健壮性点。若 M4 用的是 EventSource，注意它**不支持 abort**，要么迁到 fetch 流式，要么手动 close + 序号保护。
3. **移动端 Markdown 表格溢出**：表格不包 `overflow-x-auto` 会在手机上把页面撑爆，问答正文直接没法看。
4. **内测用户不会用**：邀请码、只收 Markdown、要等状态变绿才能问、引用怎么点——写成 3 分钟使用说明（`docs/retro/beta-guide.md`），否则反馈全是"怎么用"而不是"哪里卡"。
5. **TanStack Query 与 zustand 边界混淆**：server state（列表/详情/状态）归 Query，client state（当前空间 id、主题、会话）归 zustand/Context。塞错位置，后面到处找补。
6. **范围失控**：作品级打磨留 v1.1 后（决策 15）。内测反馈驱动打磨，别猜需求、别炫技。
