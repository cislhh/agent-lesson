# M5 第 20 周：数据层重构 + 管理台

## 本周目标与验收

- [ ] 目标：完成前端基建（Tailwind + shadcn/ui 落地）、数据层重构（TanStack Query + API client）、状态管理决策落地，并交付管理台四个页面
- [ ] 验收 1：`pnpm dev:web` 起前端无报错，shadcn 的 Button/Badge/Dialog 在页面中可用
- [ ] 验收 2：全库搜索 `setInterval` 无业务轮询残留（文档状态轮询改用 refetchInterval / invalidate）
- [ ] 验收 3：把 localStorage 里的 token 改成一个无效字符串 → 发任意请求 → 自动跳转 /login（401 拦截闭环）
- [ ] 验收 4：空间管理可用：创建空间 / 改名 / 成员列表 / 切换角色（管理员↔成员）/ 移除成员
- [ ] 验收 5：文档列表：状态徽章 / 失败原因 / 重试入口可用；分片预览能看到 chunks 与 headingPath；上传支持拖拽 + 多文件 + 进度

**任务安排**：工作日隔天 3h → 20.1（基建，约 2h）、20.2（数据层，约 3h，**第 1 天就做**）、20.3（状态管理，约 1.5-2h）；周末 6h → 20.4（空间管理页，约 2.5h）、20.5（文档列表页，约 1.5h）、20.6（分片预览 + 上传打磨，约 2h）。时间紧时先保证 20.2 和 20.4，其余按优先级顺延到周末弹性区。

---

## 任务 20.1 前端基建：Tailwind + shadcn/ui 落地（工作日约 2h）

### 为什么
M1-M4 的前端大概率是手写样式或裸 CSS。管理台和问答界面都要统一组件（按钮/弹窗/徽章/侧栏），shadcn/ui 是"拷源码进项目"的组件方案，与 Vite SPA 天然契合，且天然"按需引入"。

### 官方链接
- Tailwind CSS Vite 安装：https://tailwindcss.com/docs/installation/using-vite
- shadcn/ui Vite 安装：https://ui.shadcn.com/docs/installation/vite
- React 19 兼容说明：https://ui.shadcn.com/docs/react-19

### 怎么做（命令级）

1. **装 Tailwind 4（Vite 插件方式，不用 PostCSS 老套路）**：
   ```bash
   cd apps/web
   pnpm add tailwindcss @tailwindcss/vite
   ```
   `vite.config.ts` 加插件：
   ```ts
   import tailwindcss from '@tailwindcss/vite'
   export default defineConfig({
     plugins: [react(), tailwindcss()],
   })
   ```
   `src/index.css` 第一行写：`@import "tailwindcss";`
2. **确认 React 19 + 依赖树干净**：
   ```bash
   pnpm why react   # 确认 apps/web 用 react@19.x
   ```
   shadcn/ui 官方支持 React 19；若 init/add 报 peer 冲突（ERESOLVE），先升级 radix-ui 相关包到支持 `react@^19` 的版本，**不要用 `--force` 硬装**。
3. **初始化 shadcn**：
   ```bash
   pnpm dlx shadcn@latest init
   ```
   按默认选项走（style: new-york、base color 任选）。init 会创建 `components.json`、`lib/utils.ts`（cn 函数）、`src/components/ui/` 目录，并写入 CSS 变量主题。
4. **按需添加本阶段要用的组件**：
   ```bash
   pnpm dlx shadcn@latest add button badge dialog dropdown-menu sheet skeleton toast alert-dialog select table
   ```
   shadcn 机制 = **把组件源码拷进 `src/components/ui/`**，所以不存在"整包引入"问题——需要什么 add 什么。week-21 还会用到 sheet（引用侧栏），现在一起加了。
5. **验证**：把默认页面里放一个 `<Button>` 和一个 `<Badge>`，跑 `pnpm dev:web` 确认样式（主题色、圆角）生效；`pnpm build:web` 通过。

### 验收
- `components.json` 存在；`src/components/ui/` 下有刚才 add 的组件源码
- 页面中 Button/Badge 渲染正常
- `pnpm build:web` 零报错（Tailwind 4 + shadcn 构建链路通）

### 常见坑
- **React 19 peer 冲突**：报 ERESOLVE 时升级 radix 相关包（`@radix-ui/react-dialog` 等）到最新版，通常已支持 React 19；`--force` 是最后手段，会掩盖真实版本问题
- **Tailwind 3 教程混入**：Tailwind 4 是 CSS-first 配置（`@import "tailwindcss"` + `@theme`），网上大量教程还是 v3 的 `tailwind.config.js` + PostCSS——只跟官方 Vite 页走
- **init 覆盖 index.css**：shadcn init 会改写 CSS 变量主题；动手前先 `git commit`，方便回退

---

## 任务 20.2 数据层重构：TanStack Query + API client（工作日约 3h，第 1 天就做）

### 为什么
M2 用 setInterval 轮询文档状态是"能用但糙"。引入 TanStack Query 统一管理 server state：缓存、失败重试、轮询（refetchInterval）、乐观更新、窗口聚焦刷新全部现成。同时把散落的 fetch 收拢成一个 API client，统一处理 401 / 超时 / 错误——week-21 的健壮性就建立在这层上。

### 官方链接（只看这些部分）
- TanStack Query 概览：https://tanstack.com/query/latest/docs/framework/react/overview
- 必看小节：Queries / Mutations / Query Invalidation / Optimistic Updates
- 不看：Infinite Queries（v1.0 用不上）、SSR（你是 SPA）、Devtools 之外的高级功能

### 怎么学
不需要完整教程。直接用，遇到"缓存不更新"就查 Invalidation、"失败回滚"就查 Optimistic Updates。写笔记时把四个关键词写清：`staleTime`、`refetchInterval`、`invalidateQueries`、`onMutate/onError 回滚`。

### 怎么做

1. **安装**：
   ```bash
   cd apps/web
   pnpm add @tanstack/react-query
   ```
2. **main.tsx 包 Provider**：
   ```tsx
   import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
   const queryClient = new QueryClient({
     defaultOptions: {
       queries: { retry: 3, staleTime: 5_000, refetchOnWindowFocus: true },
     },
   })
   // <QueryClientProvider client={queryClient}> 包住 <App/>
   ```
3. **写统一 API client（`src/lib/api.ts`）**——401/超时/错误收敛到一处：
   ```ts
   const BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:3000'

   export class ApiError extends Error {
     constructor(public status: number, message: string) { super(message) }
   }

   export async function api<T>(path: string, init?: RequestInit): Promise<T> {
     const token = useAuthStore.getState().token          // 见任务 20.3
     const controller = new AbortController()
     const timer = setTimeout(() => controller.abort(), 15_000)  // 统一超时 15s
     try {
       const res = await fetch(`${BASE}${path}`, {
         ...init,
         signal: controller.signal,
         headers: {
           'Content-Type': 'application/json',
           ...(token ? { Authorization: `Bearer ${token}` } : {}),
           ...init?.headers,
         },
       })
       if (res.status === 401) {                           // token 过期：清会话 + 跳登录
         useAuthStore.getState().logout()
         window.location.href = '/login'
         throw new ApiError(401, '登录已过期')
       }
       if (!res.ok) throw new ApiError(res.status, await res.text())
       return res.json() as Promise<T>
     } finally { clearTimeout(timer) }
   }
   ```
4. **重构两处现有调用**：
   - 文档列表/状态 → `useQuery`；轮询用 `refetchInterval`，且文档全进终态时停轮询：
     ```ts
     useQuery({
       queryKey: ['documents', spaceId],
       queryFn: () => api<Document[]>(`/spaces/${spaceId}/documents`),
       refetchInterval: (query) =>
         query.state.data?.some(d => d.status === 'PROCESSING') ? 5_000 : false,
     })
     ```
   - 上传/重试等写操作 → `useMutation` + `queryClient.invalidateQueries(['documents', spaceId])`
   - **把 M2 的 setInterval 全部删掉**
5. **写笔记 `docs/learning/tanstack-query-notes.md`**（M2 起笔记入库是自举语料，写进平台自己）：Query key 层级设计、staleTime vs refetchInterval、乐观更新回滚写法、为什么 server state 不进 zustand。

### 验收
- 全库 `grep -r "setInterval" apps/web/src` 无业务轮询残留
- 断网时发请求，Network 面板能看到自动重试（默认 3 次）
- token 改坏后发请求 → 自动跳 /login
- 能讲清：乐观更新为什么要在 onMutate 存旧值、onError 回滚

### 常见坑
- **Query key 层级**：`['spaces', spaceId, 'documents']` 优于 `['documents']`——invalidateQueries 靠前缀精确失效
- **client state 塞进 Query**：当前选中的空间 id、侧栏开关是 client state，放 zustand/useState，不放 Query
- **轮询不停**：PROCESSING 才需要轮询；READY/FAILED 是终态，用 `refetchInterval: (query) => ... ? 5000 : false` 停掉
- **401 到处写**：别在每个页面各写一遍 401 判断，全部走 api client 一处

---

## 任务 20.3 状态管理决策：zustand（禁 redux，讲清取舍）（工作日约 1.5-2h）

### 为什么
前端强手最容易犯"工具箱思维"——redux 是行业默认，但本项目引入它是纯负担。本周把全局状态方案定下来并落地，写进 `docs/design/state-management.md`。

### 怎么学（10 分钟，不是学 redux，是学"怎么选"）
- **redux**：样板多（action/reducer/selector）、异步要 thunk 或 RTK Query——而 RTK Query 与 TanStack Query 职责**完全重叠**。引入 redux 意味着同时维护两套 server state 心智。**否决**。
- **zustand**：无 Provider、hooks 直取、按 selector 订阅、中间件齐全（persist）。适合"当前用户/当前空间/主题"这类全局 client state。**采用**。
- **React Context**：内置、零依赖，适合低频全局状态（主题/语言）；高频更新会让消费组件整棵重渲染。作为 zustand 的补充而非替代。

**决策：全局状态用 zustand；低频 UI 状态（如主题）可用 Context。项目禁止 redux。**

### 怎么做
1. **安装**：`cd apps/web && pnpm add zustand`
2. **建 `src/stores/auth.ts`**（与 M1 的 JWT 衔接）：
   ```ts
   import { create } from 'zustand'

   interface AuthState {
     token: string | null
     user: { id: string; email: string } | null
     setAuth: (a: { token: string; user: AuthState['user'] }) => void
     logout: () => void
   }

   export const useAuthStore = create<AuthState>((set) => ({
     token: localStorage.getItem('token'),
     user: null,
     setAuth: ({ token, user }) => {
       localStorage.setItem('token', token)
       set({ token, user })
     },
     logout: () => {
       localStorage.removeItem('token')
       set({ token: null, user: null })
     },
   }))
   ```
   （token 放 localStorage 还是内存 + 静默续期，是安全取舍——把结论写进决策记录，v1.0 选最简单方案即可）
3. **登录页接入**：把原来的 setState 换成 `useAuthStore.getState().setAuth(...)`，让 20.2 的 api client 能读到 token。
4. **写 `docs/design/state-management.md`**：三方案对比表 + 决策 + 边界规则（server state→Query / client state→zustand / 低频 UI→Context）。

### 验收
- 登录后刷新页面仍保持登录态（token 持久化生效）
- 对着决策记录能讲 3 分钟：为什么 redux 被否决
- `package.json` 无 redux / @reduxjs/toolkit 依赖

### 常见坑
- **selector 滥用**：`useAuthStore((s) => s.token)` 按需取；把 `setAuth` 这种稳定引用误放进 useEffect 依赖数组会引发重渲染问题
- **persist 与手写 localStorage 双写**：用了 zustand persist 中间件就别再手写 localStorage，二选一

---

## 任务 20.4（周末）空间管理页（约 2.5h）

### 为什么
M1 后端已有空间 + 成员两档权限（RBAC 最小集），前端把管理能力补上：创建/改名空间、看成员、切换角色、移除成员。这是"管理员"角色的核心工作面。

### 官方链接
无——调你自己的 M1 API。路由以实际为准，示例（若不一致，改成你的真实路由）：
`GET /spaces`、`POST /spaces`、`PATCH /spaces/:id`、`GET /spaces/:id/members`、`PATCH /spaces/:id/members/:userId/role`、`DELETE /spaces/:id/members/:userId`

### 怎么做
1. **页面结构**：空间列表（卡片或表格：名称/成员数/创建时间）→ 新建空间（Dialog + 表单）→ 行内改名（Dialog）→ 点成员数进入成员面板（Dialog + 成员表格）
2. **数据层全走 TanStack Query**：`useQuery(['spaces'])`；`useMutation(createSpace)` 成功 `invalidateQueries(['spaces'])`；改名用乐观更新（onMutate 存旧值，onError 回滚）
3. **成员面板**：每行显示邮箱 + 角色；角色用 Select 切换（管理员/成员）；移除用 AlertDialog 二次确认
4. **权限联动**：只有"管理员"角色能看到管理按钮——**这只是体验层，安全以 M1 后端 Guard 为准**，前端隐藏 ≠ 安全
5. **路由**：在现有路由上加 `/spaces`（react-router 一条新 Route）

### 验收
- 创建空间 → 列表即时出现；改名、切角色、移除成员刷新后状态保持
- 后端拒绝时（如移除最后一个管理员）前端 toast 错误信息，不静默失败
- 手机宽度下页面不破（表格响应式）

### 常见坑
- **乐观更新回滚漏写**：onError 必须用 onMutate 存的旧值还原，否则失败后 UI 是错的
- **边界操作**：移除自己、移除最后一个管理员——后端要有约束，前端把错误 toast 出来就行
- **角色枚举硬编码**：`'admin' | 'member'` 放 `packages/shared` 与后端共用，别前端写一套字符串

---

## 任务 20.5（周末）文档列表页（约 1.5h）

### 为什么
内测用户要看到"我传的文档现在什么状态"，失败了要知道为什么、能不能重试。

### 怎么做
1. `useQuery(['documents', spaceId])` 拉列表；每行：文件名、状态徽章（Badge：PROCESSING 灰 / READY 绿 / FAILED 红）、上传时间
2. **状态轮询**：`refetchInterval` 只在存在 PROCESSING 时开启（见 20.2 坑，别傻轮询）
3. **FAILED 行**：显示失败原因（后端返回的 error 字段）+ "重试"按钮 → `useMutation(retryDocument)` + invalidate
4. **状态枚举与后端对齐**：`packages/shared` 定义 `export type DocumentStatus = 'PROCESSING' | 'READY' | 'FAILED'`（以你 M2 实际枚举为准），两端共用
5. 空列表时给空态：引导去上传页

### 验收
- 上传一个新文档 → 列表自动出现并流转 PROCESSING → READY（不用手动刷新）
- 故意传坏文件 → 显示 FAILED + 原因 + 重试；重试成功后变 READY
- 无文档时显示空态引导

### 常见坑
- **状态字符串不一致**（大小写/命名）→ 全部走 shared 类型
- **终态还轮询**：后端日志如果每 5s 一次打点，就是 refetchInterval 没在终态停掉

---

## 任务 20.6（周末）分片预览页 + 上传页打磨（约 2h）

### 分片预览（约 1h）
- **为什么**：调试检索质量最直接的工具——"为什么这个问题检索不到"，看文档被切成什么样、headingPath 对不对，一眼就懂。M2 的标题感知分片效果全靠这里验证。
- **怎么做**：文档列表每行加"分片"入口 → 页面（或侧栏）列出该文档所有 chunks：序号、headingPath 面包屑、字符数、text 前 200 字（可展开全文、可复制）。API 示例 `GET /documents/:id/chunks`（以 M2 实际为准）。
- **验收**：任意文档能看清完整分片序列与 headingPath；能据此说出"这文档切太碎 / 切太粗"
- **坑**：分片多时分页（每页 50 条）；text 全展开会让 DOM 卡，默认截断 + 展开按钮

### 上传页打磨（约 1h）
- **为什么**：M2 的裸 `<input type="file">` 对内测用户不友好。
- **怎么做**：
  1. 拖拽区：onDragOver / onDrop + 拖入高亮态（`react-dropzone` 可以，但手写 30 行足够）
  2. 多文件：drop 的 FileList 循环加入待传队列
  3. 进度：**fetch 没有上传进度事件**——用 XMLHttpRequest 的 `upload.onprogress` 或 axios 的 onUploadProgress；简化方案：按文件粒度显示"已上传 N/M" + 单个文件成功勾选
  4. 失败文件：行内重试按钮，不整批重来
- **验收**：拖拽 3 个 .md 文件 → 全部上传且有进度反馈；失败的可单独重试
- **坑**：拖拽要 `e.preventDefault()`（否则浏览器直接打开文件）；上传成功 ≠ 可检索（入库是异步的），页面要引导"状态变绿（READY）后才能提问"

---

## 产出物清单（本周）

- [ ] apps/web：Tailwind 4 + shadcn/ui 基建（components.json、`src/components/ui/` 组件）
- [ ] apps/web：`src/lib/api.ts`（401/超时/错误统一处理）+ TanStack Query 重构（无 setInterval）
- [ ] apps/web：`src/stores/auth.ts`（zustand）+ 登录页接入
- [ ] 管理台四页面：空间管理 / 文档列表 / 分片预览 / 上传打磨（均已提交 git）
- [ ] `docs/design/state-management.md`
- [ ] `docs/learning/tanstack-query-notes.md`（记得入库当语料）

## 复盘问题（周日晚写进 docs/retro/w20.md）

1. 重构到 TanStack Query 时最痛的是哪一处？setInterval 迁移到 refetchInterval 有坑吗？
2. 乐观更新在哪个接口上做了？回滚逻辑写对了吗？
3. 分片预览有没有帮你发现检索质量问题的线索？记下来，week-21 内测时验证。
4. 管理台四个页面哪个最费时间？week-21（问答打磨）能复用哪些组件？
