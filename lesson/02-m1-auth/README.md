# M1 认证与权限（第 4-6 周）—— 从"谁都能访问"到"登录 + 空间级权限"

## 本阶段目标

做完 M1，你将得到：
1. **一个带真实认证的后端**：邀请码注册（邮箱 + 密码，bcrypt 哈希存储）+ 登录签发 JWT（7 天有效）
2. **一套 RBAC 最小权限系统**：空间 + 成员两档角色（ADMIN / MEMBER），Guard 全链路拦截
3. **一个能登录操作的前端**：注册/登录页、token 存取、路由守卫、空间与成员管理界面
4. **一个可演示的闭环**：邀请码注册 → 登录 → 建空间 → 邀请成员 → 管理员 vs 普通成员权限差异

你将学会（每个都能讲清楚）：哈希 vs 加密、bcrypt 的 salt 与成本因子、JWT 结构（签名 ≠ 加密、无状态 vs session）、Guard / Middleware / Interceptor 的区别、Reflector + 自定义装饰器实现 RBAC、401 vs 403 的语义。

**前置依赖**：M0 已就绪（pnpm monorepo、NestJS + Prisma + Postgres、六张业务表已含 User/Space/Membership、线上最小版）。M1 全部在既有骨架上长出来，**不新建项目**。

## 时长与预算

3 周 × 13.5h ≈ **40h**。工作日碎片时间做概念任务（4.1/4.2、5.1/5.2、6.1/6.2），周末 6h 做整块开发（4.3、5.3、6.3）。

## 验收标准（M1 结束必须能演示）

- [ ] 管理员用脚本预生成邀请码，注册两个账号（管理员 + 普通成员）
- [ ] 登录返回 accessToken（7 天有效）；错误密码、过期 token 返回 401
- [ ] 管理员建空间 → 邀请成员 → 成员能查看空间内容
- [ ] 普通成员尝试删除空间/改设置 → 403；管理员操作成功 → 权限差异清晰可见
- [ ] 未登录访问任何业务接口 → 401（全局 AuthGuard）
- [ ] 数据库里 passwordHash 是 bcrypt 哈希；任何接口返回都不含 passwordHash
- [ ] 同一个邀请码第二次注册 → 失败（一次性，并发安全）
- [ ] 录屏存 `docs/retro/m1-demo.mp4`，复盘写进 `docs/retro/m1.md`

## 学习点清单（概念任务，验收 = 能讲清楚）

| 概念 | 验收问题 |
|------|----------|
| 哈希 vs 加密 | 为什么密码必须哈希而不是加密？bcrypt 的 salt 存在哪？成本因子调高/调低各有什么影响？ |
| JWT | header/payload/signature 各是什么？为什么"签名 ≠ 加密"？为什么无状态？vs session 何时选谁？ |
| Guard / Middleware / Interceptor | 三者执行顺序？为什么权限检查放 Guard 而不是 Middleware？Reflector 是干什么的？ |
| RBAC 最小集 | 为什么角色放 Membership 而不放 User？401 和 403 分别什么时候用？ |
| DTO 校验 | ValidationPipe 的 whitelist 原理？为什么 passwordHash 绝不能出现在接口返回里？ |
| 前端认证 | localStorage 存 token 的 XSS 风险？httpOnly cookie 的取舍？401 拦截为什么必须统一做？ |

## 每周概览

| 周 | 主题 | 主要产出 | 文档 |
|----|------|----------|------|
| 4 | 密码学与注册 | bcrypt 接入、DTO 校验、invite_codes 表、注册接口（事务 + 并发安全） | week-04.md |
| 5 | JWT 与登录 | 登录签发 JWT、AuthGuard + @Public、前端登录页 + token 管理 + 路由守卫 | week-05.md |
| 6 | 授权与空间成员 | RolesGuard + @Roles、空间 CRUD、成员管理、端到端权限演示 | week-06.md |

## 产出物清单

- `docs/learning/`：password-hashing.md、dto-validation.md、jwt-basics.md、nestjs-guards.md
- `docs/design/`：auth-flow.md（认证时序）、permissions.md（权限模型与矩阵）
- 代码：auth 模块（register / login / me）、spaces + members 模块、common/guards 与 decorators、前端认证与空间界面
- `docs/retro/`：w4.md、w5.md、w6.md、m1-demo.mp4、m1.md

## 常见总坑（先看再开工）

1. **bcrypt 原生依赖与 Node 版本**：bcrypt 是 C++ 原生模块，新 Node 大版本发布初期常无预编译二进制，安装/运行报错。用 LTS Node（`.node-version` 固定 20/22）；装不上再换 bcryptjs（纯 JS，API 一致，概念相同）
2. **JWT secret 硬编码 / 进 git**：secret 必须放 `.env`（`.env` 不进 git），用 `openssl rand -base64 48` 生成
3. **401 vs 403 语义混淆**：未认证（没 token / token 失效）= 401；已认证但没权限（不是成员 / 角色不够）= 403
4. **邀请码并发消耗**：不能"先查再用"，必须原子条件更新（updateMany）+ 事务，否则并发请求会重复消耗
5. **token 过期的前端处理**：必须在统一 apiFetch 里拦截 401 → 清 token → 跳登录，别在单个页面处理
6. **passwordHash 泄漏**：任何接口返回都别丢整个 user 对象，用 Prisma `select` 只挑安全字段
