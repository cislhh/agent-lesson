## Why

团队现有的免费项目管理工具无法提供甘特图、清晰的父子任务汇总、工时填报和跨项目成员排期，导致项目经理难以识别超载、依赖冲突和延期风险。现在需要建设一个排期优先的全栈项目管理平台，既解决真实团队管理问题，也集中展示复杂前端交互与可解释的数据逻辑能力。

## What Changes

- 新增工作区、多项目、成员角色和工作日历管理。
- 新增多级任务树，并以叶子任务作为人员、计划和工时事实来源。
- 新增项目级工作流、状态流向、标签和简化的自定义字段配置。
- 新增多人任务、按成员计划工时、每日投入和跨项目资源负载视图。
- 新增甘特图、完成到开始依赖、循环检测、锁定计划和风险展示。
- 新增可解释的智能排期草案、当前/建议计划切换审核、过期检测、原子应用和版本记录，不要求同屏双计划条。
- 新增手动工时日志、计划与实际偏差以及项目和成员报告。
- 新增操作记录、风险通知、全局搜索和个人工作视图。
- 建立 Next.js 全栈模块边界、单一事实、mock 隔离、并发保护和反过度工程化规范。
- 明确首版不包含聊天、在线文档、网盘、审批、计时器、低代码平台和黑盒全自动排期。

## Capabilities

### New Capabilities

- `workspace-and-access`: 工作区、成员、角色、项目成员关系、工作日历和访问控制。
- `projects-and-task-hierarchy`: 项目生命周期、多级任务树、叶子任务事实和父任务自动汇总。
- `task-workflows-and-fields`: 项目工作流、状态流向、标签、任务内置字段和简化自定义字段。
- `resource-capacity-planning`: 多人任务、按成员工时、每日计划投入、容量和跨项目负载。
- `gantt-dependency-planning`: 甘特图、任务日期、完成到开始依赖、循环检测和锁定计划。
- `explainable-scheduling`: 可解释排期草案、模式切换审核、选择应用、过期检测和计划版本。
- `time-tracking-and-reporting`: 手动工时日志、父子汇总、计划实际偏差和统计报告。
- `activity-and-notifications`: 操作记录、任务与排期通知、全局搜索和个人工作入口。

### Modified Capabilities

无。当前仓库没有已有 capability specs。

## Impact

- 将新增 Next.js 全栈应用及工作区、项目、任务计划、资源计划、排期、工时和活动模块。
- 将新增任务、工作流、参与人、每日投入、依赖、排期草案、工时日志和操作记录等持久化模型。
- 将新增服务端权限、运行时输入校验、事务、并发版本和稳定业务错误接口。
- 将新增任务树、看板、甘特图、资源时间轴、工时报告和个人工作等高交互页面。
- 将新增单元、集成、端到端和目标数据规模性能测试。
- 技术栈确认为 Next.js App Router + TypeScript、Prisma、Zod、Supabase 托管 PostgreSQL 与 Supabase Auth、shadcn/ui，并部署到 Vercel。
- 首版不使用 Supabase Storage、Realtime 和 Edge Functions；甘特交互采用 SVAR React Gantt Community，测试采用 Vitest、React Testing Library、Playwright 和 PostgreSQL Testcontainers。
