# Repository Agent Rules

## Mandatory command rule

- 开始工作前阅读并遵守 `/Users/azo/.codex/RTK.md`。
- 所有 shell 命令默认使用 `rtk` 前缀，例如 `rtk git status`、`rtk pnpm test`、`rtk openspec status`。

## Specification source of truth

- 本仓库使用 OpenSpec 作为需求、方案、任务和变更生命周期的唯一正式标准。
- `openspec/specs/` 保存已生效能力规范；`openspec/changes/` 保存正在规划或实施的变更。
- 新能力或重大变更使用 `openspec-propose`；修订现有 change 使用 `openspec-update-change`。
- 只有 change 达到 apply-ready 后才能进入实现；实现使用 `openspec-apply-change`。
- 实现完成后按需要使用 `openspec-sync-specs`，最终使用 `openspec-archive-change` 归档。
- 需求变化必须先更新 OpenSpec artifacts，再修改实现；禁止让代码、独立设计文档和 OpenSpec 同时成为真源。
- `docs/superpowers/specs/` 下的既有文档仅作为本次 OpenSpec 转换的历史输入，不再继续维护。

## Skill policy

- 本仓库明确禁止使用任何 `superpowers` skill，即使环境已安装或其他规则建议使用。
- OpenSpec lifecycle skills 决定规范流程和变更范围。
- 实际开发、诊断、设计和评审优先使用 Matt Pocock 系列 skills。
- 不确定该使用哪个 Matt skill 时，先使用 `ask-matt` 路由。

推荐路由：

- 技术选择和调查顺序：`decision-mapping`
- 领域术语和模型：`domain-modeling`、`ubiquitous-language`
- 模块接口和接缝：`codebase-design`、`design-an-interface`
- 按 OpenSpec tasks 实现：`implement`
- 测试驱动功能或修复：`tdd`
- Bug 与性能回归：`diagnosing-bugs`
- 分支或变更评审：`review`、`code-review`
- 重构规划：`request-refactor-plan`
- 合并冲突：`resolving-merge-conflicts`

Matt skills 必须服从当前 OpenSpec change 的范围和 requirements，不得自行扩大产品范围。

## Engineering governance

- Next.js 的 `app/` 只负责路由、布局、参数解析和模块编排；业务规则放入所属业务模块。
- 业务模块只能通过公开接口交互，禁止跨模块导入内部文件。
- 一个事实只有一个真源：契约、权限、工作流、每日投入、工时日志和路由规则不得散落复制。
- Mock 只能用于测试、本地种子、演示或明确的 `__dev__/`；正式模块不得依赖或失败回退到 mock。
- 没有接口文档、历史数据或用户确认时，禁止猜测式字段兼容和静默兜底。
- 简单赋值、布尔切换和一一映射直接写；只有真实业务流程、真实复用或副作用隔离才抽象。
- 不提前建设通用 CRUD 引擎、查询 DSL、低代码平台或无真实调用方的公共层。
- 权限、输入校验、事务和并发保护必须在服务端执行，不能依赖前端隐藏。
- 工时和容量使用整数分钟；计划日期使用工作区日历日期；审计时间使用 UTC 时间戳。
- 测试通过模块公开接口验证行为，不绑定内部实现。

## Change discipline

开发前必须明确：

- 当前 OpenSpec change 和 task 编号；
- 受影响 capability requirements 与 scenarios；
- 所属业务模块和公开接口；
- 数据、契约和权限真源；
- 需要的验证证据。

交付前必须确认：

- OpenSpec task 状态与实际实现一致；
- 没有超出 change 范围的功能；
- 没有跨模块内部导入、正式 mock 依赖或猜测式兼容；
- 关键权限、事务、并发和错误路径有测试；
- 已运行与风险匹配的测试、类型检查、Lint 和必要构建验证；
- 未在缺少验证时宣称完成。

