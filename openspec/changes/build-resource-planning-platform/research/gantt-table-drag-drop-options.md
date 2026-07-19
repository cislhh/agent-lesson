# Gantt, Table, And Drag-And-Drop Options

调查日期：2026-07-19

## 结论摘要

shadcn/ui 不能单独实现本项目的甘特工作台。它提供可复制和定制的 UI 原语；官方组件目录没有 Gantt，官方 Data Table 文档也明确采用 TanStack Table 指导开发者按业务自行构建。它仍适合按钮、菜单、弹窗、表单、提示和任务表格的视觉层，但不提供时间轴布局、虚拟化、依赖连线或排期编辑引擎。

用户最终确定许可证硬门槛：候选必须使用明确的 OSI 开源许可，完整源码可审计，允许个人和公司内部永久免费使用，不需要 license key、域名登记、水印、试用期或续期，也不能依赖付费版或私有 API 才能运行主功能。GSTC 因此已淘汰，不再作为等待授权的候选。

当前候选顺序为：

1. **SVAR React Gantt Community + shadcn 外围界面**：MIT、React 原生、完整源码可审计，先验证免费 Community 的主功能和目标规模。
2. **DHTMLX Gantt Community**：MIT、成熟且性能证据更强；若 SVAR Community 失败，再通过一个只使用公开 API 的薄 Client Component 验证。

不再把自定义完整时间轴作为默认路线。只有两个安全开源候选都被具体证据淘汰，且用户重新授权后，才讨论自研。

## DHTMLX 官方 React 文档复核

用户补充的 [React Gantt 概览](https://docs.dhtmlx.com/gantt/zh/integrations/react/overview/) 是有效且重要的新信息。DHTMLX 10 提供了正式的声明式 React 封装器、props/state 数据绑定、React 模板、hooks 和底层 API ref；从维护体验看，它确实优于自行操作 DHTMLX DOM。

但官方文档同时明确限定：

- 正式 React 封装器只随 Commercial、Enterprise 和 Ultimate 许可提供；
- 公共 npm 包 `@dhtmlx/trial-react-gantt` 是评估版，会显示评估信息；
- 生产包 `@dhx/react-gantt` 来自私有 npm registry，需要商业许可与构建密钥；
- 调查时官方 React 产品页显示价格从 1,599 美元起；
- Community v10 的 `dhtmlx-gantt` 本体是 MIT，但不包含这个正式 React 封装器。官方要求 Community 用户采用单独的 JavaScript Gantt + React 集成指南。

因此，“免费 Community”与“官方 React 封装器”必须当作两个不同方案，不能因为 `dhtmlx-gantt` 是 MIT 就推断 `@dhx/react-gantt` 也可免费生产使用。

### 免费 Community 的直接使用方案

若不购买许可证，可以使用 `dhtmlx-gantt` Community，并按照官方 React 指南在一个叶子 Client Component 中完成初始化、数据解析、事件转发和卸载。这个适配器不等同于二次开发或 fork：

- 不修改第三方源码；
- 不读取或覆盖未公开内部状态；
- 不依赖内部 DOM class、monkey patch 或私有 API；
- 只使用官方 `config`、`templates`、events、parse/serialize 和 destructor；
- 第三方数据对象与应用任务契约之间只保留一个明确转换接缝；
- DHTMLX 只负责视图与交互，任务、权限、依赖合法性和排期仍以服务端模块为真源。

这条路线比混合自研风险低，符合“不改造第三方内部、宁可取舍功能”的偏好，但需接受以下产品降级。

### Community 可直接保留的核心能力

- 多级任务树、项目和里程碑；
- 可配置网格列、内联编辑、排序和筛选；
- 时间尺度、任务条移动和 resize；
- 四类依赖，产品层只开放 Finish-to-Start；
- 整图与单任务只读控制，可表达锁定任务；
- smart rendering，大于本项目 1,000 任务目标的官方示例；
- 键盘导航、Tooltip、主题和公开模板；
- 自定义字段可通过公开 columns/template/editor 配置展示，但保存仍走应用服务端接口。

### Community 必须取舍的能力

- 没有 baselines/custom task layers：不在同一行叠加“当前计划 + 建议计划”；改为在同一张甘特图上切换“当前计划 / 建议预览”，旁边显示变更清单与原因；
- 没有资源管理与任务分组：跨项目成员排期不强塞进 Gantt，改为独立的简化成员×日期负载表/热力表；
- 没有自动排期：继续由本项目服务端纯计算模块生成草案，这是既定架构而非降级；
- 没有项目/资源多日历：继续由工作区日历和每日投入领域规则计算，Gantt 只展示最终日期；
- 没有多任务拖动、undo/redo、关键路径、未排期任务和 split tasks：首版不提供；
- Community 没有正式 React wrapper：必须接受一个小型 Client Component 适配器，但不在第三方内部做任何改造。

### 修订后的推荐

若不购买 DHTMLX 商业许可，优先验证 **DHTMLX Community 黑盒接入 + 明确功能取舍**，不再优先建设完整自定义时间轴。一次性原型只验证 Next.js Client Component 生命周期、1,000 任务 smart rendering、任务/依赖编辑事件、动态列和模式切换，不尝试补齐 PRO 功能。

如果上述两个核心取舍——“草案改为模式切换”和“资源排期改为独立简化负载表”——不可接受，再回到 SVAR 或混合自研路线。

## shadcn/ui 的能力边界

- 官方组件目录包含 Calendar、Data Table、Dialog、Tooltip 等基础组件，没有 Gantt；
- 官方 Data Table 不是一个覆盖所有业务的成品组件，而是基于 TanStack Table 的构建指南；
- shadcn 适合承担设计语言和外围控件，不应被当作任务排期、依赖图或资源时间轴引擎；
- 社区 registry 中即使存在名为 Gantt 的代码，也不能等同于 shadcn 官方能力，仍需独立核对许可证、维护和目标规模。

## 候选评估

### GSTC

GSTC (`gantt-schedule-timeline-calendar`) 在纯功能上是当前最匹配的候选：树形行、virtual scroll、移动/resize、依赖线、同行多 item 和可配置列表，使其有机会用同一个组件覆盖项目甘特、当前/建议排期对比以及成员资源时间轴。官方当前示例已使用 Next.js 16 App Router、React 19 和 TypeScript。

但它不是开源软件。免费许可要求注册、域名/license key、有限期限，并对非营利属性和完整应用 MIT/ISC 公开源码设置条件；其他应用只有两个月不可续期 trial。仓库主要提供压缩发行物而非可维护源码，且许可证允许供应商调整条款和暂停授权。

**结论：** 已淘汰。自定义限制许可证、license key、域名登记、期限和续期均违反项目的开源免费硬门槛。详见 [GSTC 专项评测](gstc-evaluation.md)。

### SVAR React Gantt Community

- npm `@svar-ui/react-gantt`，调查时版本 `2.7.1`，MIT；官方仓库 2026-06 仍活跃；
- React 原生，官方声明支持 React 19、Next.js/SSR、TypeScript；
- 开源版包含层级任务、依赖、任务条拖拽、可配置时间尺度、网格列、排序和筛选；
- 官方仓库包含 10,000 任务、3 年时间范围的性能示例；
- 官方把 baselines、markers、working-day calendar、auto-scheduling、resource planning 等放在 PRO 版；
- 本项目的排期算法和资源容量本就由自己的领域模块负责，因此不需要购买其计算能力；真正风险是免费版能否在同一任务行中显示“当前计划 + 建议计划”两层，以及能否承载动态自定义字段编辑。

**修订结论：** 第一候选。MIT、React 原生、完整源码可审计，维护活跃，并覆盖任务树、依赖、拖拽、动态列和目标规模。原型只验证 Community 公开能力；任何需要 PRO 或私有 API 的部分直接取舍，不做内部改造。

### 自定义混合方案

- shadcn 官方 Data Table 路线本身基于 TanStack Table；调查时 `@tanstack/react-table` 为 `8.21.3`；
- `@tanstack/react-virtual` 调查时为 `3.14.6`，MIT，适合限制大型任务树实际挂载的 DOM 行数；
- 自定义时间轴可以与任务树共用同一可见行模型，最容易实现父子展开同步、动态字段列、锁定状态和排期草案图层；
- 任务层级移动、看板排序可使用 dnd-kit 或 Pragmatic Drag and Drop；时间轴日期移动和左右 resize 使用 Pointer Events 与明确坐标转换更合适；
- 需要自行建设时间刻度、滚动同步、任务条碰撞区域、依赖连线和键盘替代操作，开发量显著高于成品甘特图库，但最能体现前端技术力。

**修订结论：** 不再作为默认候选。只有 SVAR Community 与 DHTMLX Community 都被具体证据淘汰，并由用户重新授权后才考虑。

### DHTMLX Gantt Community

- 调查时 `dhtmlx-gantt` 为 `10.0.0`，Community Edition 为 MIT；
- 支持层级网格、时间轴、四种依赖、拖拽，smart rendering 默认启用；官方提供 30,000 任务示例；
- 不是 React 原生组件，需要以命令式实例嵌入 Client Component 并自行管理生命周期；
- 自动排期、资源管理和 critical path 属于 PRO，这对本项目不是致命问题，因为这些规则由自己的后端负责；
- 但用于额外绘制建议任务条的 `addTaskLayer` 在官方 API 导航中标为 PRO，直接影响本项目核心的排期草案叠加。

**最终结论：** 第二候选。MIT、源码可审计且功能成熟；若 React 原生的 SVAR Community 不能满足主功能或目标规模，再只使用 Community 公开 API 建立薄 Client Component 验证，不以自定义图层模拟 PRO。

### Frappe Gantt

- 调查时版本 `1.2.2`，MIT，项目仍活跃；
- 提供时间尺度、任务条、依赖、节假日和日期编辑，适合简单甘特图；
- 官方公开能力没有覆盖与本项目同等级的任务树表格、行虚拟化和复杂自定义列；也不是 React 原生工作台组件。

**结论：** 适合简单展示，不适合本项目主工作台，不进入原型。

### 其他方案

- `gantt-task-react` 调查时最后发布仍是 2022 年，不作为绿地项目核心依赖；
- Bryntum、DHTMLX PRO、Syncfusion 等商业完整方案可减少实现量，但会增加许可证成本与作品集部署限制，首版不优先；
- 不引入同时维护自身任务模型、工作流规则或自动排期事实的第三方平台层，避免与 OpenSpec 领域真源冲突。

## 原型必须验证的事实

- DHTMLX Community 在 1,000 个三级任务下，折叠、展开、垂直滚动和横向缩放没有明显卡顿，smart rendering 正常生效；
- 内置任务树、动态字段列与时间轴共享展开状态、筛选和选中状态；
- 支持任务条移动、左右 resize、创建/删除 Finish-to-Start 依赖，以及锁定任务禁止编辑；
- 可通过公开 API 在“当前计划 / 建议预览”两套数据间稳定切换，并在图外显示变更说明，不实现同一行基线叠加；
- Client Component 重挂载、开发热更新和路由切换后没有重复实例、重复事件或残留 DOM；
- 能作为 Next.js Client Component 叶子使用，不要求把整个工作台变为客户端应用；
- 不依赖付费能力、私有 API、内部 DOM 结构、fork 或 monkey patch；
- 为拖拽提供键盘或表单编辑替代路径。

## 官方资料

- [shadcn/ui Components](https://ui.shadcn.com/docs/components)
- [shadcn/ui Data Table](https://ui.shadcn.com/docs/components/data-table)
- [SVAR React Gantt](https://svar.dev/react/gantt/)
- [SVAR React Gantt GitHub](https://github.com/svar-widgets/react-gantt)
- [GSTC GitHub](https://github.com/neuronetio/gantt-schedule-timeline-calendar)
- [GSTC 专项评测](gstc-evaluation.md)
- [DHTMLX Gantt Community GitHub](https://github.com/DHTMLX/gantt)
- [DHTMLX React Gantt 概览](https://docs.dhtmlx.com/gantt/zh/integrations/react/overview/)
- [DHTMLX React Gantt 安装](https://docs.dhtmlx.com/gantt/zh/integrations/react/installation/)
- [Community JavaScript Gantt 与 React](https://docs.dhtmlx.com/gantt/zh/integrations/react/js-gantt-react/)
- [Community 与 PRO 版本对比](https://docs.dhtmlx.com/gantt/zh/guides/editions-comparison/)
- [DHTMLX Gantt Performance](https://docs.dhtmlx.com/gantt/guides/performance/)
- [DHTMLX addTaskLayer](https://docs.dhtmlx.com/gantt/api/method/addtasklayer/)
- [Frappe Gantt GitHub](https://github.com/frappe/gantt)
- [TanStack Table](https://tanstack.com/table/latest)
- [TanStack Virtual](https://tanstack.com/virtual/latest)
- [dnd kit](https://dndkit.com/)
- [Pragmatic Drag and Drop](https://atlassian.design/components/pragmatic-drag-and-drop/)
