# RAG 平台学习 Resources

高信任度资源清单。讲解/练习的知识从这里来，不靠模型参数记忆。标注"用于"= 什么时候翻它。

## Knowledge

### 部署概念（M0 周 1）
- [阿里云备案官方帮助](https://help.aliyun.com/zh/icp-filing/)
  ICP 备案的权威来源：法律依据（《非经营性互联网信息服务备案管理办法》）、流程、材料、时长。用于：任何"备案"相关疑问。未备案后果官方原话：**罚款和关闭**。
- [阿里云域名备案流程（图文教程）2025](https://developer.aliyun.com/article/1680430)
  社区整理的端到端备案图文流程。用于：第 20 周实际备案时对照操作。
- [阿里云轻量应用服务器](https://www.aliyun.com/product/swas) / [腾讯云轻量应用服务器](https://cloud.tencent.com/product/lighthouse)
  国内 VPS 套餐与价格。用于：只了解 2C4G 价位，第 20 周再买。
- [Cloudflare DNS 文档](https://developers.cloudflare.com/dns/)
  权威 DNS 概念页。用于：A/AAAA/CNAME 记录、TTL、代理状态（橙云）——本周核心。
- [Cloudflare：什么是 A 记录](https://www.cloudflare.com/zh-cn/learning/dns/dns-records/dns-a-record/)
  A 记录 = 域名 → IPv4 地址的映射。用于：理解"输入网址 → 找到服务器 IP"。
- [Cloudflare：DNS 如何工作](https://cloudflare-docs.cloudflare-docs.workers.dev/fundamentals/concepts/how-cloudflare-works/)
  域名/DNS/服务器三者的关系图。用于：画出完整路径。

### NestJS（M0 周 1-2）
- [NestJS 官方文档](https://docs.nestjs.com/)（[中文镜像](https://docs.nestjs.cn/)）
  权威。本周必看：First steps、Controllers、Providers、Modules、Dependency Injection。其余章节后面里程碑再回来。

### Prisma + Postgres（M0 周 1-2）
- [Prisma Getting Started](https://www.prisma.io/docs/getting-started)
  权威入门。用于：schema、migrate dev、Prisma Client 增删改查。
- [Prisma Schema 参考](https://www.prisma.io/docs/orm/reference/prisma-schema-reference)
  用于：写 schema 时查语法。
- [pgvector 官方 Docker 镜像](https://hub.docker.com/r/pgvector/pgvector)
  自带 vector 扩展的 Postgres 镜像。用于：本地起库（M2 需要，先养成用它的习惯）。

### 工程骨架（M0 周 1-3）
- [pnpm workspaces](https://pnpm.io/workspaces)
  用于：monorepo 结构（apps/* + packages/*）。
- [Vite 指南](https://vite.dev/guide/) 与 [React 19](https://react.dev/)
  用于：前端壳。注意 Vite 新模板默认 React 19。

## Wisdom (Communities)

- [r/LocalLLaMA](https://reddit.com/r/LocalLLaMA)
  本地/开源模型圈高信号社区。用于：了解模型生态、看别人踩过的 embedding/rerank 坑。
- [r/RAG](https://reddit.com/r/RAG)
  RAG 专门社区。用于：检索/分片/评估方案的现实讨论（注意甄别软文）。
- 本地：无。若以后想找线下同好（AI 应用开发者聚会），再补。

## Gaps

- **中文社区的高信度 NestJS 教程稀缺**（多营销号）——已通过"以官方文档为准"规避，不用补。
- 备案**各省管局实际审核时效**无官方统一数字（7–20 工作日是行业经验值，PLAN 已采用）。第 20 周实际操作时以阿里云控制台提示为准。
