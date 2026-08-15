# M1 第 6 周：授权与空间成员（RBAC）（2026-09 起）

## 本周目标与验收

- [ ] 目标：空间 CRUD + 成员管理（两档角色），RolesGuard + @Roles 落地；前端管理界面；端到端权限演示
- [ ] 验收 1：管理员建空间 → 邀请成员 → 成员能看到空间内容
- [ ] 验收 2：普通成员删除空间 / 改设置 / 移除成员 → 403；管理员同操作 → 成功
- [ ] 验收 3：非成员访问空间 → 403；未登录 → 401
- [ ] 验收 4：改角色后权限立即生效（无需重新登录）
- [ ] 验收 5：录屏演示全流程，存 `docs/retro/m1-demo.mp4`；M1 复盘写进 `docs/retro/m1.md`

**任务安排**：工作日隔天 3h → 任务 6.1、6.2；周末 6h → 任务 6.3。

---

## 任务 6.1 Guard vs Middleware vs Interceptor + Reflector（工作日约 2h）

### 为什么
NestJS 的请求处理是"洋葱模型"：中间件 → 守卫 → 拦截器 → 管道 → handler。搞不清谁在什么时候干什么，就会把权限检查写错地方（最常见：写进 Middleware，结果拿不到装饰器元数据）。Reflector 是"让 Guard 能读装饰器"的钥匙——6.3 的 RolesGuard 全靠它。

### 官方链接
- NestJS Middleware：https://docs.nestjs.com/middleware
- NestJS Guards：https://docs.nestjs.com/guards （重点看 "Authorization" 的 RolesGuard 例子——Reflector 的标准用法）
- NestJS Interceptors：https://docs.nestjs.com/interceptors
- 请求生命周期（执行顺序权威表）：https://docs.nestjs.com/faq/request-lifecycle
- 自定义装饰器：https://docs.nestjs.com/custom-decorators （看 SetMetadata 部分）

### 看哪部分
- 请求生命周期：**必看**，把执行顺序表抄进笔记
- Guards 的 RolesGuard：必看，逐行理解 Reflector.getAllAndOverride
- Interceptors：只看"包裹 handler 前后"的概念，rxjs 细节跳过（M4 流式响应再细学）
- 跳过：Middleware 的依赖注入高级用法、函数式中间件

### 怎么学
1. 抄写**执行顺序表**（来自 request-lifecycle 文档），写进 `docs/learning/nestjs-guards.md`：
   ```
   请求 → Middleware（最早，可终结请求）→ Guard（能不能访问？）→ Interceptor（before）→ Pipe（转换/校验）→ Handler → Interceptor（after）→ ExceptionFilter（异常兜底）
   ```
2. 用自己的话填一张"各管什么"表：
   | 组件 | 管什么 | 典型用途 | 能读装饰器元数据吗 |
   |------|--------|----------|-------------------|
   | Middleware | 请求前/后的通用处理 | 日志、CORS、静态文件 | 不能（拿不到路由元数据） |
   | Guard | 能不能访问（认证/授权） | AuthGuard、RolesGuard | 能（ExecutionContext + Reflector） |
   | Interceptor | 包裹 handler、改响应 | 日志、缓存、统一响应包装 | 能 |
   | Pipe | 数据转换/校验 | DTO 校验 | 否 |
3. 回答"为什么权限检查放 Guard 而不是 Middleware"：Middleware 执行时**还没有完成路由匹配**，拿不到 handler 上的装饰器元数据；Guard 在 handler 前、能通过 Reflector 读到 @Roles 等元数据，且有类型安全的 ExecutionContext。
4. **亲手理解一遍"反射"**（6.3 会落地成代码）：
   ```ts
   // @SetMetadata 只是"往 handler 的元数据上写键值"
   export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);
   // Reflector 只是"读"：
   this.reflector.getAllAndOverride('roles', [context.getHandler(), context.getClass()]);
   ```
   理解 `getAllAndOverride` 的优先级：handler（方法）> class（控制器），方法上的装饰器覆盖控制器上的。

### 怎么做（项目内）
在 `docs/design/permissions.md` 里规划 6.3 要用的三个文件的职责与数据流：@Roles 装饰器（写元数据）、RolesGuard（读元数据 + 判角色）、SpaceMemberGuard（查 membership + 挂 role），并画出执行顺序（AuthGuard 全局 → SpaceMemberGuard → RolesGuard）。代码 6.3 落地。

### 验收
- 能画出一次请求经过全部组件的顺序；能讲清"为什么权限检查不能放 Middleware"
- 能解释 Reflector 在 RolesGuard 里的作用（读 @Roles 写下的元数据）

### 常见坑
- **把权限检查写进 Middleware** → 拿不到 @Roles 元数据，只能做粗糙判断
- **Interceptor 改响应忘 return** → 响应被吞掉（rxjs 流没接上），接口卡死
- **分不清全局/局部绑定**：APP_GUARD 全局、@UseGuards 局部；局部多个 Guard 按声明顺序执行（6.3 会用到顺序）
- **getAllAndOverride 与 get 的区别**：get 只读 handler 自己的，Override 会合并 handler 与 class 两层

---

## 任务 6.2 RBAC 最小集：空间级角色模型（工作日约 1.5h）

### 为什么
"认证"（你是谁）做完，本周做"授权"（你能干什么）。本项目是"空间 + 成员"两档——最精简的 RBAC。设计决策要提前想清楚（角色放哪张表、401/403 怎么分），否则 6.3 会边写边改。

### 官方链接
- HTTP 状态码 401：https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/401
- HTTP 状态码 403：https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/403
- NestJS 官方 RolesGuard（授权例子）：https://docs.nestjs.com/guards#authorization
- RBAC 概念（NIST 定义）：https://csrc.nist.gov/projects/role-based-access-control

### 看哪部分
- MDN 401/403：只看语义定义与响应头说明
- NIST：只看 "What is RBAC" 一段（用户 - 角色 - 权限三者关系）
- NestJS RolesGuard：结合 6.1 再读一遍，确认反射流程

### 怎么学
1. 想清楚两个设计问题，写进 `docs/design/permissions.md`：
   - **为什么角色放 Membership 而不是 User**：一个用户在不同空间可以是不同角色（A 空间管理员、B 空间普通成员）。放 User 表 = 全局只有一个角色，做不了"空间级权限"
   - **为什么角色每次查库、不放 JWT**：角色会变（改角色 / 移除成员），token 7 天才过期；放 token 里，改完角色要等过期才生效。每次请求查 membership = 权限实时生效，代价是多一次查询（本项目量级无所谓）
2. 画出**权限矩阵**（抄进笔记）：
   | 操作 | 未登录 | 成员(MEMBER) | 管理员(ADMIN) |
   |------|--------|--------------|---------------|
   | 查看空间详情 / 成员列表 | 401 | ✓ | ✓ |
   | 改名 / 删除空间 | 401 | 403 | ✓ |
   | 邀请成员 / 改角色 / 移除成员 | 401 | 403 | ✓ |
   - 补充边界规则：空间创建者自动成为 ADMIN；**owner 不可被降级 / 移除**（防止最后一个管理员把自己锁在外面）
3. 明确 401 vs 403 的判定边界（写进笔记）：
   - 401：没有 token / token 无效 / token 过期 → AuthGuard 抛 UnauthorizedException
   - 403：有身份但不是成员（SpaceMemberGuard）/ 是成员但角色不够（RolesGuard）→ ForbiddenException

### 怎么做（项目内）
本周只产出 `docs/design/permissions.md`（含权限矩阵 + 两条设计决策 + 边界规则）。6.3 照它实现。

### 验收
- 能讲清"角色为什么放 Membership"和"为什么每次查库而不放 JWT"
- 能对着权限矩阵讲出每一格的判定来源（哪个 Guard 抛的）

### 常见坑
- **把角色塞进 JWT** → 改角色 / 移除成员后，旧 token 在 7 天内依然有效，权限不实时
- **401 / 403 混用** → "不是成员"返回 401 是错的（你是有身份的，只是没资格）；前端据此决定"跳登录"还是"提示无权限"
- **忘了 owner 保护规则** → 管理员把唯一 owner 降级 / 移除后，空间失去管理员，谁也管不了
- **以为前端隐藏按钮 = 安全** → 前端只是体验，安全必须靠后端 Guard；演示时要用 curl 绕过前端证明

---

## 任务 6.3（周末 6h）空间 CRUD + 成员管理 + 端到端演示

### 为什么
M1 的收官：把认证 + 授权拼成完整的业务闭环，并完成"邀请码注册 → 登录 → 建空间 → 邀请成员 → 权限差异"的验收演示——这是 M1 能"讲给任何人听"的证据。

### 官方链接
- Prisma 复合唯一键查询：https://www.prisma.io/docs/orm/prisma-client/queries/unique （看 "Compound unique" 小节：where 的 `spaceId_userId` 语法）
- NestJS 自定义装饰器（SetMetadata）：https://docs.nestjs.com/custom-decorators
- Prisma $transaction（创建空间两步原子化）：https://www.prisma.io/docs/orm/prisma-client/queries/transactions

### 看哪部分
- 复合唯一键：只看 "Compound unique" 语法，其余跳过
- 自定义装饰器：只看 SetMetadata 部分（6.1 已学 Reflector，这里对照确认）

### 怎么学
6.3 是"应用 + 演示课"：先照"怎么做"实现（Guard → spaces → members → 前端），每完成一层用 curl 验证一层；最后按"端到端演示"脚本完整走一遍并录屏。权限矩阵那 8 个格子是验收核心，务必逐格 curl。

### 怎么做（命令级，照顺序执行）

**后端：**

1. **@Roles 装饰器** `apps/server/src/common/decorators/roles.decorator.ts`：
   ```ts
   import { SetMetadata } from '@nestjs/common';
   import { Role } from '@prisma/client';
   export const ROLES_KEY = 'roles';
   export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
   ```
2. **RolesGuard** `apps/server/src/common/guards/roles.guard.ts`：
   ```ts
   @Injectable()
   export class RolesGuard implements CanActivate {
     constructor(private reflector: Reflector) {}
     canActivate(context: ExecutionContext): boolean {
       const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
         context.getHandler(),
         context.getClass(),
       ]);
       if (!required?.length) return true;              // 没标 @Roles 的接口不拦
       const { user } = context.switchToHttp().getRequest();
       const roles = user.spaceRole ? [user.spaceRole] : (user.roles ?? []);
       return required.some((r) => roles.includes(r));
     }
   }
   ```
   RolesGuard 返回 false 时 Nest 默认抛 **403 Forbidden**——正好符合语义。
3. **SpaceMemberGuard** `apps/server/src/common/guards/space-member.guard.ts`（成员身份 + 角色解析，**必须在 AuthGuard 之后执行**）：
   ```ts
   @Injectable()
   export class SpaceMemberGuard implements CanActivate {
     constructor(private prisma: PrismaService) {}
     async canActivate(context: ExecutionContext): Promise<boolean> {
       const req = context.switchToHttp().getRequest();
       const spaceId = req.params.spaceId;
       const membership = await this.prisma.membership.findUnique({
         where: { spaceId_userId: { spaceId, userId: req.user.id } },
       });
       if (!membership) throw new ForbiddenException('你不是该空间成员');
       req.user.spaceRole = membership.role;   // 挂角色，供 RolesGuard 读取
       return true;
     }
   }
   ```
   注：`spaceId_userId` 是 Prisma 为 `@@unique([spaceId, userId])` 生成的复合查询键（M0 schema 已定义）。
4. **Spaces 模块**（`apps/server/src/spaces/`）：
   - `POST /spaces`：只需登录（创建时还没有 membership）。**事务**：create space + create membership(ADMIN)。返回空间 + myRole。
   - `GET /spaces`：我的空间列表，`findMany({ where: { members: { some: { userId } } } })`。
   - `GET /spaces/:spaceId`：`@UseGuards(SpaceMemberGuard)`，返回空间 + **myRole**（前端据此渲染按钮）。
   - `PATCH /spaces/:spaceId`：`@UseGuards(SpaceMemberGuard, RolesGuard)` + `@Roles('ADMIN')`。
   - `DELETE /spaces/:spaceId`：同上（ADMIN 才可删）。
   - DTO：`CreateSpaceDto`（name @IsString @MinLength(1)、description @IsOptional）、`UpdateSpaceDto`。
5. **Members 模块**（`apps/server/src/spaces/members.controller.ts`，前缀 `spaces/:spaceId/members`，全部 `@UseGuards(SpaceMemberGuard)`）：
   - `GET /`：成员列表（所有成员可见）。
   - `POST /`：邀请成员 `{ email, role? }`，`@UseGuards(SpaceMemberGuard, RolesGuard)` + `@Roles('ADMIN')`。按 email 找用户 → 不存在 404 → 已在空间 409 → 创建 membership（role 默认 MEMBER）。
   - `PATCH /:userId`：改角色，`@Roles('ADMIN')`。**owner 不可改**（target 是 owner → 400）。
   - `DELETE /:userId`：移除成员，`@Roles('ADMIN')`。**owner 不可移除**（400）。
   - DTO：`InviteMemberDto`（email @IsEmail、role? @IsEnum(Role)）、`UpdateMemberRoleDto`（role @IsEnum(Role)）。
   - 新增字段都要声明在 DTO 里才放行（全局 `whitelist: true` 自动剔除未声明字段）。
6. **curl 全量验证权限矩阵**（每个格子都测一遍）：
   ```bash
   # 准备：管理员 token、成员 token（两个账号）
   ADMIN_TOKEN=<admin 登录返回的 accessToken>
   MEMBER_TOKEN=<member 登录返回的 accessToken>
   # 建空间
   curl -X POST http://localhost:3000/spaces -H "Authorization: Bearer $ADMIN_TOKEN" \
     -H 'Content-Type: application/json' -d '{"name":"团队知识库"}'
   SPACE_ID=<返回的 id>
   # 邀请成员
   curl -X POST http://localhost:3000/spaces/$SPACE_ID/members \
     -H "Authorization: Bearer $ADMIN_TOKEN" \
     -H 'Content-Type: application/json' -d '{"email":"member@test.com"}'
   # 权限矩阵抽查：
   curl -i http://localhost:3000/spaces/$SPACE_ID                                  # 401（未登录）
   curl -i http://localhost:3000/spaces/$SPACE_ID -H "Authorization: Bearer $MEMBER_TOKEN"  # 200
   curl -i -X DELETE http://localhost:3000/spaces/$SPACE_ID -H "Authorization: Bearer $MEMBER_TOKEN"  # 403
   curl -i -X DELETE http://localhost:3000/spaces/$SPACE_ID -H "Authorization: Bearer $ADMIN_TOKEN"   # 200
   ```
   把 401 / 403 / 200 三种结果贴进笔记。

**前端：**

7. **页面与 API 方法**：
   - `apps/web/src/api/spaces.ts`：封装 list / create / get / update / remove + members 的 list / invite / updateRole / remove，全部走 apiFetch（自动带 token）。
   - `/spaces` 页面：空间列表 + 新建空间表单（新建 → POST → 刷新列表 → 跳详情）。
   - `/spaces/:spaceId` 页面：
     - 顶部：空间名 + 描述（ADMIN 可编辑：改名 / 删除按钮，**用接口返回的 myRole 判断显隐**）
     - 成员区：成员列表（邮箱 + 角色徽章）；ADMIN 才显示：邀请表单（邮箱 + 角色下拉）、角色下拉修改、移除按钮
     - 错误处理：403 时显示"无权限"提示（而不是跳登录——401 才跳登录）
8. **验证前端**：管理员浏览器看得到管理按钮；成员账号（无痕窗口）登录，同一页面看不到管理按钮，直接用 curl 绕过前端试删除 → 403（证明安全在后端）。

**端到端演示（M1 验收录屏脚本，按顺序做）：**

9. 生成 2 个邀请码：`pnpm --filter server gen:invites -- 2`
10. 无痕窗口 A（管理员）：码1 注册 admin@test.com → 登录 → 建空间"团队知识库" → 邀请 member@test.com
11. 无痕窗口 B（成员）：码2 注册 member@test.com → 登录 → 打开被邀请的空间 → 看到空间详情 + 成员列表
12. 成员尝试删除空间：界面上没有删除按钮；curl 验证 403
13. 管理员把 member 角色改为 ADMIN → 成员刷新 → 出现管理按钮 → 删除成功 → 管理员再改回 MEMBER → 刷新 → 按钮消失（**演示权限实时生效**）
14. 未登录访问 `/spaces` → 401 → 自动跳登录页
15. 录屏：macOS `Shift + Cmd + 5` 区域录制，存 `docs/retro/m1-demo.mp4`
16. **M1 复盘** `docs/retro/m1.md`（学到了什么 / 卡在哪 / 下周目标 / 给 PLAN 的反馈），并更新 PLAN.md 里程碑状态
17. **加分项（可选，时间够再做）**：把 M1 部署到线上 VPS（build 前端 scp、docker compose build api、`npx prisma migrate deploy`、验证线上注册/登录/权限），或补上周的 throttler。

### 验收
- [ ] 权限矩阵 8 个格子 curl 全过（401 / 200 / 403 / 200 …）
- [ ] 成员账号改角色后权限立即生效（无需重新登录）
- [ ] 前端：空间列表 / 详情 / 成员管理界面可用，管理按钮按 myRole 显隐
- [ ] 录屏 `docs/retro/m1-demo.mp4` + 复盘 `docs/retro/m1.md` 存在
- [ ] 能讲清 RolesGuard 中 Reflector 的作用、SpaceMemberGuard 与 AuthGuard 的执行顺序、角色为什么每次查库

### 常见坑
- **Guard 顺序**：AuthGuard 是全局的（APP_GUARD），先于局部 Guard 执行；SpaceMemberGuard 必须拿到 `req.user`（AuthGuard 挂的）才能查 membership，顺序错了会空指针
- **@Roles 与 ROLES_KEY 拼写不一致** → 装饰器写了但 Guard 读不到，权限等于没设（所有成员都能删空间）
- **复合唯一键查询语法**：`where: { spaceId_userId: { spaceId, userId } }`，别写成 `where: { spaceId, userId }`（Prisma 会报错）
- **忘了 myRole** → 前端永远不知道当前用户是啥角色，管理按钮永远不显示；让 `GET /spaces/:id` 返回 myRole

---

## 产出物清单（本周）

- [ ] `docs/learning/nestjs-guards.md`、`docs/design/permissions.md`
- [ ] 后端：@Roles + RolesGuard + SpaceMemberGuard、spaces 模块、members 模块（邀请 / 改角色 / 移除）
- [ ] 前端：/spaces、/spaces/:spaceId（成员管理 + 设置）
- [ ] `docs/retro/m1-demo.mp4`、`docs/retro/m1.md`、PLAN.md 里程碑状态更新
- [ ] （可选）线上部署 M1 / throttler

## 复盘问题（周日晚写进 docs/retro/w6.md，或并入 m1.md）

1. 请求在 RolesGuard 里"反射"到了什么？为什么 Guard 能读到装饰器而 Middleware 不能？
2. 角色为什么每次查 DB 而不是放 JWT？两种方案各自的利弊，什么场景会选放 token？
3. 你的接口 401 / 403 分对了吗？有没有"无权限却返回 401"的地方？
4. 邀请成员用 email 而不是 userId，有什么好处？有什么风险（提示：猜邮箱、错邀请）？
5. M1 结束——现在能完整讲"带 token 的请求从浏览器到数据库"的链路吗？比 M0 多了哪些环节？下一步 M2 入库管道，你最担心什么？
