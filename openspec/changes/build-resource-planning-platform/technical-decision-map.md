# Technical Decision Map

> 本文件是 `decision-mapping` 的调查导航，不是独立规范。正式结论以同一 change 的 `design.md`、capability specs 和 `tasks.md` 为唯一真源；票据全部解决后使用 `openspec-update-change` 同步并校验。

## #1: Package Manager

Blocked by: none
Type: Discuss

### Question

项目使用哪个包管理器，如何保证本地与 CI 安装一致？

### Answer

已解决：使用 pnpm。初始化后提交 `pnpm-lock.yaml`，并在 `package.json#packageManager` 固定实际使用的 pnpm 精确版本；本地与 CI 均执行 lockfile 严格安装。

## #2: Node.js Version And Project Bootstrap

Blocked by: #1
Type: Research

### Question

如何选择 Node.js 版本并初始化 Next.js 工程？

### Answer

已解决：不手工逐个创建基础文件。实施开始时使用 pnpm 调用 Next.js 官方 `create-next-app@latest` 初始化 App Router + strict TypeScript 工程，并提交生成的 lockfile。Node.js 选择初始化时满足最新版 Next.js engines 的最新 LTS 主版本，同时在仓库中固定精确版本。

2026-07-19 调查基线：npm `next@latest` 为 `16.2.10`，要求 Node.js `>=20.9.0`；当前选择 Node.js 24 LTS，工作环境版本为 `24.13.0`。真正初始化时再次核对，最终安装版本以 lockfile 和仓库版本文件为准。

## #3: Test Framework Combination

Blocked by: #2
Type: Research

### Question

单元、模块集成、React 组件和端到端测试分别使用什么工具？

### Answer

已解决：遵循 Next.js 官方测试指南支持的组合，而不是寻找不存在的单一“官方测试框架”。使用 Vitest 作为统一测试运行器，React Testing Library 测试必要的同步 Client Component 交互；使用 Playwright 覆盖关键端到端流程与 async Server Components。服务端领域规则和模块接口主要由 Vitest 覆盖，数据库集成测试连接隔离的 PostgreSQL 测试库，不用 SQLite 模拟 PostgreSQL 行为。

## #4: Test Database Isolation

Blocked by: #3
Type: Research

### Question

Prisma/PostgreSQL 集成测试如何创建隔离数据库、执行迁移和清理数据，同时保持本地与 CI 一致？

### Answer

已解决：采用分层隔离。Prisma 业务模块的 Vitest 集成测试使用一次性 PostgreSQL Testcontainer，启动后通过 `prisma migrate deploy` 应用仓库迁移；每次测试命令使用新容器，首版单 worker 串行运行并在测试间清理业务数据。真实 Supabase Auth 会话只在必要的 Playwright 端到端套件中通过 Supabase CLI 本地栈验证。

Prisma Migrate 始终是业务 schema 的唯一迁移真源；自动化测试不得连接生产、预览或个人开发数据库，也不得在缺少容器运行时时静默回退。PostgreSQL 镜像版本在 Supabase 项目创建后与其实际主版本对齐。

研究记录：[research/test-database-isolation.md](research/test-database-isolation.md)

## #5: Gantt, Table, And Drag-And-Drop Stack

Blocked by: #2
Type: Research

### Question

哪套表格、拖拽和甘特图组合能支持 1,000 任务虚拟化、任务树同步、依赖连线、排期草案叠加和可编辑交互？

### Answer

已解决候选范围。甘特图库必须使用明确的 OSI 开源许可，完整源码可审计，允许个人与公司内部永久免费使用，不需要 license key、域名登记、水印、试用期或续期，也不能依赖付费版或私有 API 才能运行首版主功能。GSTC 因自定义限制许可证和许可检查机制永久淘汰；商业与 trial 包不进入候选。

最终选择 MIT 的 SVAR React Gantt Community 作为首版甘特图库：React 原生、完整源码、维护活跃，且一次性原型已通过目标规模、任务树、依赖、任务条拖拽/缩放、锁定拦截、动态列和 Next.js 客户端生命周期验证。DHTMLX Community 保留为未来重新选型时的候选，但首版不再建立第二套原型。Frappe Gantt 虽为 MIT，但缺少目标工作台所需的任务树/虚拟化能力，不进入原型。

任何必须依赖 SVAR PRO 的基线、资源、工作日历或自动排期能力直接做产品取舍，不修改第三方内部。原型确认 Community 不提供同屏基线能力；首版按 #11 的产品决定在“当前计划”和“建议计划”间切换查看，不提供同屏双计划条。

研究记录：[research/gantt-table-drag-drop-options.md](research/gantt-table-drag-drop-options.md)

GSTC 排除依据：[research/gstc-evaluation.md](research/gstc-evaluation.md)

## #10: Gantt Interaction Prototype

Blocked by: #5
Type: Prototype

### Question

SVAR React Gantt Community 能否不依赖 PRO 或私有 API，直接稳定支持 1,000 任务、任务树、动态列、依赖、锁定任务和当前/建议模式切换？

### Answer

已解决：`@svar-ui/react-gantt@2.7.1` Community 通过首版核心技术验证。一次性 Next.js 16 原型使用 1,000 个展开任务、810 条完成到开始依赖和 52 个锁定叶子任务；718px 高的宿主窗口只保留约 22 行和 21 个任务条在 DOM 中，滚动到 12,000px 后仍保持相同数量级并显示对应后续任务。

社区公开 API 已验证多级树折叠、动态“开发分支”列、依赖线、未锁定任务拖动与缩放、`IApi.intercept` 锁定拦截，以及 1,000 任务的当前/建议数据集切换。开发模式测得动态列提交约 17.2ms、模式切换提交约 26.8ms；这些数字只作为原型证据，不是正式性能预算。

Next.js 接入有两项硬约束：甘特宿主及 Willow 主题层必须有受限高度才能触发窗口化；甘特叶子必须通过 `dynamic(..., { ssr: false })` 只在浏览器挂载，否则库生成的网格背景会产生 hydration mismatch。修正后浏览器无 warning/error，Lint 和生产构建通过。

原型没有连接 Prisma、Supabase、Auth 或真实业务模块，也没有模拟 PRO 功能。SVAR 将 Baselines 列为 PRO，因此社区版不承诺同屏当前/建议双条；首版产品交互按 #11 使用模式切换。

证据：[../../../prototypes/svar-gantt/NOTES.md](../../../prototypes/svar-gantt/NOTES.md)

## #11: Proposal Comparison UX

Blocked by: #10
Type: Discuss

### Question

是否接受首版在“当前计划”和“建议计划”间切换查看，并通过变更数量、任务级原因和日期差异文本辅助审核，而不要求同屏双条基线叠加？

### Answer

已解决：保留“当前计划 / 建议计划”模式切换，并通过变更数量、任务级原因、日期差异以及非纯颜色提示辅助审核；取消同屏当前/建议双计划条。首版不依赖 SVAR PRO、付费或私有 API，不 fork、monkey patch，也不自行复刻 PRO Baselines。

## #6: Scheduling Execution Model

Blocked by: #2
Type: Discuss

### Question

首版排期计算应在请求内同步完成，还是引入后台任务和队列？

### Answer

已解决：首版使用请求内同步计算，不引入后台任务系统或消息队列。排期模块在事务外读取不可变快照并执行纯计算，典型数据目标为 3 秒内生成草案；客户端展示明确的 pending 状态，成功后持久化草案，正式计划只在用户确认应用时进入短事务。

只有目标规模性能证据显示计算无法稳定落在部署平台请求预算内，或产品新增离线批量排期、可靠重试、定时执行等真实需求时，才单独提出 change 评估后台任务方案。不得为了“以后可能需要”提前引入队列。

## #7: Cache And Read Models

Blocked by: #6, #10
Type: Discuss

### Question

父任务汇总、资源负载和大型视图是否需要外部缓存或持久化读模型？

### Answer

已解决：首版以 PostgreSQL 查询、批量聚合和必要索引为主，不引入 Redis，也不预建持久化读模型。只有目标规模性能测试证明上述方式仍无法达标时，才增加可从事实表重建的读模型或缓存；任何派生存储都不能成为业务事实来源。

## #8: Logging, Error Tracking, And Performance Monitoring

Blocked by: #2
Type: Discuss

### Question

如何同时覆盖服务端结构化日志、异常追踪、前端 Web Vitals 和关键业务操作追踪，又避免重复建设？

### Answer

已解决：首版只建设最低可用的错误定位能力，不引入完整可观测平台。使用 Vercel 自带运行日志；未知服务端错误生成追踪 ID，客户端仅收到安全提示与该追踪 ID；预期业务失败继续使用稳定业务错误码；Next.js 错误边界负责页面级失败反馈。日志不得记录密码、令牌或敏感正文。

首版不引入 Sentry、OpenTelemetry、Pino、外部日志平台、告警系统或自建监控面板。Vercel Web Analytics、Speed Insights 和第三方性能追踪均不作为首版阻塞项，只有部署后出现真实定位或性能度量需求时再单独评估。

## #9: OpenSpec Reconciliation

Blocked by: #4, #6, #7, #8, #10, #11
Type: Discuss

### Question

所有技术票据解决后，如何进入实现？

### Answer

已解决：已使用 `openspec-update-change` 把最终决策同步到 proposal、design、受影响 capability specs 和 tasks，删除已解决的 Open Questions，并通过 strict validation。规划 artifacts 已达到 apply-ready；只有用户随后明确授权开始实现，才进入 `openspec-apply-change`。
