# GSTC Evaluation

调查日期：2026-07-19

状态：已淘汰。用户明确要求安全、永久免费、无密钥/域名/续期限制的开源甘特图库；GSTC 不满足该硬门槛。本文件只保留为排除依据。

候选：[neuronetio/gantt-schedule-timeline-calendar](https://github.com/neuronetio/gantt-schedule-timeline-calendar)

## 结论

GSTC 是目前功能上最贴近本项目的候选，但免费许可不适合直接用于一个可能被公司项目组使用的产品。只有在以下任一条件成立后，才应进入生产候选原型：

1. 项目严格满足其免费许可条件，并由作者书面确认个人使用方式符合许可；或
2. 用户购买商业许可，并确认 Vercel 生产域名、预览域名、CI 和团队开发者数量均被覆盖。

在获得明确许可前，可以阅读源码仓库中的示例和文档，但不应把 trial/free key 当作长期生产授权，也不应基于两个月试用期建立核心产品依赖。

用户随后确认：项目既是个人作品，也计划作为未来公司内部实际使用的工具，虽然不会作为商品对外销售。公司内部使用仍会带来直接或间接经营与管理收益，因此不能按当前 LICENSE 默认认定为免费使用。决策为：不使用 GSTC free/trial key 开发生产版本；只有取得供应商对该内部使用场景的书面免费豁免或购买商业许可后，才重新开启 GSTC 选型。

## 功能匹配度

GSTC 的公开能力比 DHTMLX Community 更贴近产品目标：

- 树形行支持多级父子层级和展开/折叠；
- virtual scroll 官方宣称可处理数十万任务，1,000 任务目标风险较低；
- 支持 item 移动、左右 resize、时间吸附和按 item 决定可编辑性；
- DependencyLines 插件可从 item 依赖数据绘制连线；
- 同一行支持多个 item，可用两条不同样式的 item 显示当前计划和建议计划，而不需要修改内部源码；
- 行可以代表成员，同一行的多个 item 可以表示跨项目每日投入，因此同一组件可承担资源时间轴；
- 列支持 resize、排序、搜索和自定义内容；
- 支持多种时间缩放、隐藏非工作时间、DST、插件和公开配置扩展；
- 当前版本使用 TypeScript 类型，npm 包在 2026-06 仍更新。

需要额外注意：官方 DependencyLines 示例通过 item 的依赖字段绘制连线，没有发现开箱即用的鼠标拖线创建依赖示例。首版可通过任务详情表单创建/删除 Finish-to-Start 依赖，再由 GSTC 渲染连线；不能假设插件已经提供完整依赖编辑器。

## React、Next.js 与运行边界

- GSTC 不是 React 原生组件，仍然需要 Client Component 中的 ref、初始化和 destroy 生命周期；
- 官方最新 React 示例已经使用 Next.js `16.2.4`、React `19.2.4`、TypeScript 和 App Router；
- 示例通过 `dynamic(..., { ssr: false })` 和 `"use client"` 禁止服务端执行，并在 effect cleanup 中调用 `destroy()`；
- 这符合本项目“Client Component 下沉到交互叶子”的边界，但仍应使用一个薄适配器隔离 GSTC state 与应用任务契约；
- 默认入口包含 WASM 构建，发行包解压约 4.85 MB；主 WASM ESM 文件约 539 KB，另有样式和按需插件。只导入所需插件，禁止把 PDF/Image 导出等大插件带入首版；
- 更新日志提到 CSP `wasm-unsafe-eval`、origin/license 检查、React action 生命周期和 resize observer 修复，说明 Vercel 域名、预览域名与安全头必须在原型中验证。

## 许可证事实

GitHub API 无法识别其许可证，npm 也标记为 `SEE LICENSE IN LICENSE`。仓库不是 MIT、Apache 或其他 OSI 开源许可证。当前 LICENSE 的关键条件包括：

- 只允许通过官方文档描述的配置方式修改，禁止其他修改；
- 禁止分发、转让、出租或再许可；
- 必须通过供应商工具注册并使用 license key，禁止绕过许可检查；
- 未购买商业许可时，免费一年只面向不获取直接或间接利益的非营利公司，并要求整个应用前后端以 MIT 或 ISC 公开源码、无需登录即可访问源码、在供应商系统登记；之后需要续期；
- 不满足免费条件的商业或非商业应用只能免费试用两个月且不能续期；
- 条款允许供应商通过邮件改变或扩展许可，并允许其在怀疑违规时暂停或终止许可。

因此“个人使用免费”不能简单理解为“任何个人作品集都可永久免费部署”。对本项目尤其重要：

- 如果实际项目组或公司使用它来提升管理效率，可能构成直接或间接商业收益；
- 如果仓库不是完整公开的 MIT/ISC 前后端源码，不满足免费一年条件；
- Vercel 的生产、预览和本地域名都可能受到 license key 的域名绑定影响；
- 即使纯个人公开项目满足当前条件，也存在年度续期和未来条款变化风险。

这不是法律意见；生产采用前必须保留供应商对具体使用方式的书面确认。

## 维护性评估

### 优点

- npm `3.43.14`，2026 年持续发布，React 生命周期问题仍在修复；
- 功能覆盖任务甘特、资源时间轴和方案对比，可减少自研大型 UI；
- 配置、state 和插件 API 足够丰富，在不修改内部实现的前提下可能覆盖首版；
- 官方提供当前 Next.js 16 App Router 示例。

### 风险

- GitHub 仓库主要发布 minified dist、类型和示例，没有可维护的 TypeScript 源码；`package.json` 的 build 脚本明确不构建源码；
- 自定义许可证、域名绑定、license key 和供应商可变条款造成强供应商锁定；
- 扩展机制允许替换 DOM 和逻辑，但这正是长期维护风险。若采用，只允许配置、state、正式插件和公开事件，不覆盖内部组件；
- 没有发现正式的键盘导航或无障碍插件说明，拖拽与 resize 必须保留任务表单替代路径；
- 官方 Next 示例直接在客户端包含离线 license key，这是其运行模型的一部分，但仍需确认密钥暴露、域名和预览部署政策；
- DependencyLines 更像渲染插件而非完整依赖编辑器。

## 与 DHTMLX Community 对比

| 维度 | GSTC | DHTMLX Community |
|---|---|---|
| 生产许可 | 自定义限制许可、注册/key/期限 | MIT，无 license key |
| Next.js | 当前 Next 16 App Router 示例 | 官方 JS+React 薄适配指南 |
| 任务树与大数据 | 支持树与 virtual scroll | 支持树与 smart rendering |
| 当前/建议同排对比 | 同行多 item 可实现 | baselines/custom layer 属于 PRO |
| 成员资源时间轴 | 同行多 item 天然适合 | resource management 属于 PRO |
| 依赖线 | 插件渲染；创建 UI 需另验 | 内建依赖编辑更成熟 |
| 键盘导航 | 未发现正式支持说明 | Community 明确支持 |
| 可检查源码 | 主要是压缩发行物 | Community 为 MIT 可读源码 |
| 长期锁定风险 | 高 | 较低 |

## 建议

- **纯功能排序：GSTC 第一。** 它最可能用一个组件覆盖项目甘特、排期预览和资源时间轴。
- **无付费长期使用排序：DHTMLX Community 第一。** GSTC 的免费条件和可变许可证不适合作为默认生产基础。
- 如果项目确定只做公开 MIT/ISC 的个人演示，仍应先向作者提供部署方式并取得书面免费授权，再做 GSTC 原型；
- 如果项目将供当前项目组、公司或任何商业环境使用，默认视为需要商业许可，在获得报价和许可文本前不进入实现。

## 官方资料

- [GSTC GitHub](https://github.com/neuronetio/gantt-schedule-timeline-calendar)
- [GSTC LICENSE](https://github.com/neuronetio/gantt-schedule-timeline-calendar/blob/master/LICENSE)
- [GSTC Documentation](https://gantt-schedule-timeline-calendar.neuronet.io/)
- [GSTC Pricing](https://gantt-schedule-timeline-calendar.neuronet.io/pricing)
- [GSTC free/trial key](https://gstc.neuronet.io/free-key)
- [GSTC current Next.js 16 example](https://github.com/neuronetio/react-gantt-schedule-timeline-calendar-example)
- [GSTC npm](https://www.npmjs.com/package/gantt-schedule-timeline-calendar)
