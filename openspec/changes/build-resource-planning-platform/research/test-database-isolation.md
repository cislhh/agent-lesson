# Test Database Isolation Research

调查日期：2026-07-19

## 结论

采用分层方案：

- Prisma 业务模块的 Vitest 集成测试使用 `@testcontainers/postgresql` 启动一次性 PostgreSQL；
- 需要验证真实 Supabase Auth 会话边界的 Playwright 流程使用 Supabase CLI 本地栈；
- Prisma schema 与 Prisma Migrate 始终是 `public` 业务表的结构和迁移真源，不创建第二套 Supabase 业务迁移；
- 单元测试和普通组件测试不启动数据库。

## 为什么不只使用 Supabase CLI

Supabase CLI 适合还原 Auth、PostgreSQL 和平台服务的完整本地环境，但它需要容器运行时并启动一组服务。它适合少量真实认证端到端测试，却会让普通领域集成测试承担更慢的启动、更大的资源占用和共享状态清理成本。

本项目不通过 Supabase Data API 访问业务表，也不以 RLS、数据库函数或 Supabase 扩展表达核心业务规则。因此，绝大多数模块集成测试只需要与生产相同语义的 PostgreSQL，而不需要完整 Supabase 平台。

## 为什么选择 Testcontainers

Testcontainers 可在测试进程中启动固定版本的 PostgreSQL，映射随机主机端口，并在测试结束后销毁容器。每次测试命令都从干净实例开始，适合验证 Prisma 查询、外键、唯一约束、事务、锁和乐观并发，且本地与支持 Docker 的 CI 使用同一路径。

PostgreSQL 镜像固定到实际 Supabase 项目的 PostgreSQL 主版本；项目创建前不猜测该版本。容器启动后设置测试专用 `DATABASE_URL`，执行 `prisma migrate deploy` 应用仓库迁移，不使用 `prisma db push`。

首版保持测试基础设施简单：每次 integration test 命令启动一个容器，集成测试单 worker 串行执行；测试之间清理业务数据并重建明确的 fixture。并发行为由单个测试主动发起并发请求验证。只有测试耗时成为真实问题时，才评估每 worker 独立 schema 或多个容器。

## Supabase CLI 的限定职责

Supabase CLI 作为开发依赖运行本地平台栈，用于 Playwright 中少量必须覆盖的真实登录、会话刷新、登出和服务端身份解析流程。启动后仍由 Prisma Migrate 向本地 PostgreSQL 的业务 schema 应用迁移；Supabase 自有 schema 由本地栈管理，应用测试不得修改其内部结构。

Supabase CLI 的 SQL/pgTAP 测试适用于数据库函数、RLS 和策略。本项目首版没有把核心业务规则放入这些机制，因此不把 pgTAP 作为主要模块测试方案。

## 运行边界

- `test:unit`：Vitest，不需要 Docker 或数据库；
- `test:integration`：Vitest + 一次性 PostgreSQL Testcontainer + Prisma migrations；
- `test:e2e`：Playwright + Next.js 应用；涉及真实认证的套件启动 Supabase CLI 本地栈；
- CI 必须提供兼容 Docker API 的容器运行时；缺少容器运行时应明确失败，不静默改连开发或生产数据库；
- 所有测试数据库 URL 必须由测试启动流程生成，禁止使用生产、预览或个人开发数据库作为自动化测试目标。

## 风险与控制

- 首次拉取镜像较慢：CI 使用镜像层缓存，但不跨测试运行复用有状态容器；
- Supabase 与 PostgreSQL 版本漂移：创建 Supabase 项目后读取真实主版本并固定测试镜像，升级通过单独 change 处理；
- 串行集成测试后期可能变慢：先度量，再考虑 worker 级隔离，不提前建设复杂测试编排；
- 两种容器入口增加认知成本：Testcontainers 只负责业务数据库集成测试，Supabase CLI 只负责平台/Auth 场景，脚本命名明确区分。

## 官方资料

- [Supabase Local Development & CLI](https://supabase.com/docs/guides/local-development)
- [Supabase Testing Your Database](https://supabase.com/docs/guides/database/testing)
- [Prisma Integration Testing](https://www.prisma.io/docs/orm/prisma-client/testing/integration-testing)
- [Deploy database changes with Prisma Migrate](https://www.prisma.io/docs/orm/prisma-client/deployment/deploy-database-changes-with-prisma-migrate)
- [Testcontainers for Node.js: PostgreSQL](https://node.testcontainers.org/modules/postgresql/)
- [Testcontainers for Node.js: Containers](https://node.testcontainers.org/features/containers/)
- [Vitest globalSetup](https://vitest.dev/config/globalsetup)
