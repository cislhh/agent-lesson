# M1 第 5 周：JWT 与登录（2026-09 起）

## 本周目标与验收

- [ ] 目标：登录签发 JWT（7 天）；AuthGuard 全局拦截；前端登录/注册页 + token 管理 + 路由守卫
- [ ] 验收 1：`POST /auth/login` 正确密码返回 `{ accessToken, user }`，错误密码 401
- [ ] 验收 2：带 token 访问 `GET /auth/me` 返回当前用户；不带 / 伪造 token → 401
- [ ] 验收 3：未登录访问任意业务接口 → 401（全局 AuthGuard 生效）
- [ ] 验收 4：浏览器登录后刷新页面仍是登录态；token 改坏 / 过期 → 自动跳登录页
- [ ] 验收 5：能对着 jwt.io 讲清 JWT 三段结构，能讲清"签名 ≠ 加密"

**任务安排**：工作日隔天 3h → 任务 5.1、5.2；周末 6h → 任务 5.3。

---

## 任务 5.1 JWT：结构、签名 vs 加密、无状态 vs session（工作日约 2h）

### 为什么
登录的本质是"服务端给你一个凭证，之后每次请求带着它证明身份"。JWT 是现在最主流的凭证格式（你的项目、面试、几乎所有现代 API 都在用）。搞不清"签名 vs 加密"，就会犯"往 JWT 里塞密码"这种致命错误。

### 官方链接
- jwt.io 调试器：https://jwt.io/ （贴 token 看三段解码结果；页面自带官方示例 token）
- JWT 介绍（英文，官方）：https://jwt.io/introduction
- NestJS 认证章节（本周先通读消化概念）：https://docs.nestjs.com/security/authentication
- @nestjs/jwt：https://github.com/nestjs/jwt （只看 register 配置与 signOptions）

### 看哪部分
- jwt.io：只看调试器三段结构 + Introduction 的 "What is JSON Web Token?" 和 "When should you use JWT?"；跳过签名算法数学
- NestJS 认证章节：通读了解全流程（注册 → 登录 → Guard），代码先不抄（5.2/5.3 再动手）
- @nestjs/jwt：只看 `signOptions`（expiresIn 格式），其余跳过
- RFC 7519：**不用看**（面试不会考到那种深度）

### 怎么学
1. 打开 jwt.io，粘贴官方示例 token，肉眼确认三段：`header.payload.signature`。
2. **亲手造一个 token 并验证"签名防篡改、不防偷看"**（本周最值得做的实验）：
   ```bash
   node -e "
   const crypto = require('crypto');
   const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
   const header = enc({ alg: 'HS256', typ: 'JWT' });
   const payload = enc({ sub: 'user-1', email: 'a@b.com', exp: Math.floor(Date.now()/1000) + 3600 });
   const sig = crypto.createHmac('sha256', 'my-secret').update(header + '.' + payload).digest('base64url');
   console.log(header + '.' + payload + '.' + sig);
   "
   ```
   把输出的 token 粘回 jwt.io：**不需要 secret 就能解码出 payload 全文**（任何人都能）；改 payload 里任何一个字符 → 验签失败。这就证明：JWT 是"签名"不是"加密"，payload 只是明文编码。
3. **写笔记** `docs/learning/jwt-basics.md`，必须覆盖：
   - 三段结构：header（算法）、payload（声明：sub / exp / iat）、signature（HMAC-SHA256(header.payload, secret)）
   - 签名 vs 加密：签名只证明"没被改过"，不隐藏内容；所以 **payload 里绝不能放密码/手机号等敏感信息**
   - 为什么无状态：服务端不存 session，每次请求验签即可 → 水平扩展友好（任何实例都能验证）
   - vs session 取舍表：
     | 维度 | JWT（无状态） | Session（服务端存储） |
     |------|--------------|---------------------|
     | 服务端存储 | 无 | 有（内存 / Redis） |
     | 主动吊销（踢人下线） | 难（过期前一直有效） | 容易（删 session） |
     | 水平扩展 | 天然支持 | 需要共享存储 |
     | 适用场景 | 无状态 API、跨域 | 需强制下线的后台系统 |
   - 本项目决策：JWT + 7 天过期；secret 放 `.env`；角色**不放** token（见 week-06，角色每次查库实时生效）

### 怎么做（项目内）
本周只写笔记。`.env` 里可以提前生成好 secret（周末 5.3 用）：
```bash
openssl rand -base64 48   # 输出复制进 apps/server/.env 的 JWT_SECRET=
```
同时在 `.env.example` 里加 `JWT_SECRET=`（占位，不填真值）。

### 验收
- 能对着自己造的 token 讲出三段各是什么；能讲"为什么 JWT 里不能放密码"
- 能讲"无状态"意味着什么、代价是什么（无法主动吊销）；本项目为什么选 JWT

### 常见坑
- **以为 payload 是加密的** → 往里面放密码/手机号。base64url 只是编码，解码不需要密钥
- **secret 太弱或硬编码** → 攻击者能伪造任意用户的 token。secret 必须随机、进 .env
- **只验签不校验 exp** → 过期 token 还能用（@nestjs/jwt 的 verifyAsync 默认会校验 exp，但手写验签时容易漏）
- **expiresIn 格式写错** → `'7d'`（ms 库格式）；写 `'7 days'` 会报错

---

## 任务 5.2 NestJS Guards 机制与 AuthGuard（工作日约 1.5h）

### 为什么
AuthGuard 是"认证"落地的机制，也是 week-06 "授权"（RolesGuard）的同款底座。先搞懂 Guard 怎么工作、ExecutionContext 是什么，后面 RBAC 就是再加一个 Guard 的事。

### 官方链接
- NestJS Guards：https://docs.nestjs.com/guards （看 CanActivate、ExecutionContext、@UseGuards、全局绑定 APP_GUARD）
- ExecutionContext：https://docs.nestjs.com/fundamentals/execution-context （只看 switchToHttp + getRequest）
- NestJS 认证章节完整示例：https://docs.nestjs.com/security/authentication （看 AuthGuard 代码：extractTokenFromHeader → verifyAsync → req.user）

### 看哪部分
- Guards 章节：必看 CanActivate 接口、@UseGuards 三种绑定（方法 / 控制器 / 全局）、"Authorization" 小节的 RolesGuard 例子（先眼熟，6.1 细讲 Reflector）
- 跳过：ExecutionContext 的高级用法（getClass/getHandler 细节留到 6.1）

### 怎么学
1. 把官方认证章节的 AuthGuard 代码**逐行抄一遍**，每行注释"在干什么"（抄写 = 强迫理解，别只读）：
   ```ts
   // 官方示例的核心流程
   // 1. 从 Authorization: Bearer <token> 里提取 token
   // 2. 没有 token → 401
   // 3. verifyAsync(token, secret) 验签 + 校验过期
   // 4. 验证失败 → 401
   // 5. 成功 → 把 payload 挂到 request.user，return true
   ```
2. 画请求流转图（写进 `docs/learning/nestjs-guards.md`）：请求 → canActivate → 提取 token → 验签 → 挂 user → true（进 handler）/ 401（拒绝）。
3. 理解全局绑定：`{ provide: APP_GUARD, useClass: AuthGuard }` 让**所有接口默认受保护**；配合 `@Public()` 装饰器放行公开接口（官方文档叫 @IsPublic）。想一想为什么"默认全拦 + 显式放行"比"默认全开 + 逐个加守卫"安全（忘加 = 漏保护 vs 忘加 = 打不开——前者危险得多）。
4. 设计决策写进 `docs/design/auth-flow.md`：
   - 注册 / 登录 / 健康检查 = @Public；其余接口全部默认受保护
   - req.user 只挂 `{ id, email }`（最小信息，角色 week-06 再挂）

### 怎么做（项目内）
代码本周不落地（5.3 做），但把方案写进 `docs/design/auth-flow.md`（含一张 mermaid 时序图：浏览器 → POST /auth/login → 服务端验密码 → 签发 token → 浏览器存 localStorage → 后续请求带 Authorization 头 → AuthGuard 验签 → 进业务 handler）。

### 验收
- 能画出"带 token 的请求经过 AuthGuard 每一步"；能解释 @Public 装饰器怎么让全局 guard 放行（提示：Reflector 读元数据，week-06 会亲手实现）
- `docs/design/auth-flow.md` 含时序图与决策

### 常见坑
- **全局 guard 忘放行注册/登录** → 用户永远注册不了、登录接口 401 死循环
- **Bearer 解析写错** → 拿到的 token 带 `Bearer ` 前缀没去掉，验签必失败
- **return true 但没挂 user** → handler 里 `req.user` 是 undefined，还得回头查库
- **把密码比较放在 guard 里** → Guard 只负责"验凭证"，"比密码"在登录接口的 service 里

---

## 任务 5.3（周末 6h）登录接口 + AuthGuard + 前端认证流

### 为什么
认证闭环第一次跑通：后端签发/校验 token，前端存取 token 并守卫路由。这也是"前后端如何配合认证"的唯一一次完整实操。

### 官方链接
- @nestjs/jwt：https://github.com/nestjs/jwt （看 register 的 signOptions：expiresIn）
- NestJS 认证章节完整示例：https://docs.nestjs.com/security/authentication （AuthGuard 代码与全局绑定）
- Vite 开发服务器代理：https://vite.dev/config/server-options （看 server.proxy）
- React Router：https://reactrouter.com/ （看 BrowserRouter / Routes / Route / Navigate）

### 看哪部分
- @nestjs/jwt：只看 register 配置；验签细节跳过（5.2 已消化）
- React Router：只看声明式路由（Routes/Route/Navigate），数据路由、loader 等跳过（M5 再深入）

### 怎么学
5.3 是"应用课"：先照"怎么做"逐步实现，遇到报错先查官方链接对应小节。完成后用验收清单逐条验证，并口头讲一遍"登录 → 存 token → 请求带 Authorization → AuthGuard 验签"的链路。

### 怎么做（命令级，照顺序执行）

**后端：**

1. **依赖 + secret**：
   ```bash
   cd apps/server
   pnpm add @nestjs/jwt
   ```
   确认 `.env` 里 `JWT_SECRET=<5.1 生成的随机串>`；`.env.example` 有占位。
2. **AuthModule 注册 JwtModule**：
   ```ts
   // apps/server/src/auth/auth.module.ts
   JwtModule.register({
     global: true,
     secret: process.env.JWT_SECRET,
     signOptions: { expiresIn: '7d' },
   })
   ```
3. **LoginDto** `apps/server/src/auth/dto/login.dto.ts`：`@IsEmail() email` + `@IsString() @MinLength(8) password`（登录只查格式，密码强度规则只放注册）。
4. **AuthService.login**：
   ```ts
   async login(dto: LoginDto) {
     const user = await this.prisma.user.findUnique({
       where: { email: dto.email.toLowerCase() },
     });
     if (!user) throw new UnauthorizedException('邮箱或密码错误');
     const ok = await bcrypt.compare(dto.password, user.passwordHash);
     if (!ok) throw new UnauthorizedException('邮箱或密码错误'); // 统一文案防用户枚举
     const payload = { sub: user.id, email: user.email };
     const accessToken = await this.jwtService.signAsync(payload);
     return {
       accessToken,
       user: { id: user.id, email: user.email, name: user.name },
     };
   }
   ```
5. **AuthGuard + @Public**：
   - `apps/server/src/common/decorators/public.decorator.ts`：
     ```ts
     import { SetMetadata } from '@nestjs/common';
     export const IS_PUBLIC_KEY = 'isPublic';
     export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
     ```
   - `apps/server/src/common/guards/auth.guard.ts`：
     ```ts
     import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
     import { Reflector } from '@nestjs/core';
     import { JwtService } from '@nestjs/jwt';
     import { Request } from 'express';
     import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

     @Injectable()
     export class AuthGuard implements CanActivate {
       constructor(private jwtService: JwtService, private reflector: Reflector) {}

       async canActivate(context: ExecutionContext): Promise<boolean> {
         const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
           context.getHandler(),
           context.getClass(),
         ]);
         if (isPublic) return true;

         const request = context.switchToHttp().getRequest<Request>();
         const token = this.extractToken(request);
         if (!token) throw new UnauthorizedException('未登录');
         try {
           const payload = await this.jwtService.verifyAsync(token, { secret: process.env.JWT_SECRET });
           request.user = { id: payload.sub, email: payload.email };
         } catch {
           throw new UnauthorizedException('登录已过期，请重新登录');
         }
         return true;
       }

       private extractToken(request: Request): string | undefined {
         const [type, token] = request.headers.authorization?.split(' ') ?? [];
         return type === 'Bearer' ? token : undefined;
       }
     }
     ```
   - **全局注册**：`app.module.ts` 的 providers 加 `{ provide: APP_GUARD, useClass: AuthGuard }`（APP_GUARD 从 `@nestjs/core` 导入）。
   - 给 `POST /auth/register`、`POST /auth/login`、`GET /health` 打 `@Public()`。
6. **GET /auth/me**：AuthController 加 `@Get('me')`，查库返回安全字段（`findUnique({ where: { id: req.user.id }, select: { id, email, name, createdAt } })`）。
7. **curl 验证**：
   ```bash
   # 登录拿 token（用上周注册的账号）
   curl -s -X POST http://localhost:3000/auth/login -H 'Content-Type: application/json' \
     -d '{"email":"admin@test.com","password":"Passw0rd"}'
   TOKEN=<返回的 accessToken>
   curl -s http://localhost:3000/auth/me -H "Authorization: Bearer $TOKEN"        # 200
   curl -i http://localhost:3000/auth/me                                         # 401 未登录
   curl -i http://localhost:3000/auth/me -H "Authorization: Bearer bad.token.x"  # 401
   ```

**前端：**

8. **装路由 + 配 Vite 代理**：
   ```bash
   cd apps/web
   pnpm add react-router
   ```
   `apps/web/vite.config.ts` 加 proxy（**为什么**：前后端统一 `/api` 前缀，开发走 Vite 代理、线上走 nginx 反代，同一份代码两处都能跑）：
   ```ts
   export default defineConfig({
     plugins: [react()],
     server: {
       proxy: {
         '/api': {
           target: 'http://localhost:3000',
           changeOrigin: true,
           rewrite: (path) => path.replace(/^\/api/, ''),
         },
       },
     },
   });
   ```
9. **fetch 封装** `apps/web/src/api/client.ts`（token 管理 + 401 统一拦截）：
   ```ts
   const TOKEN_KEY = 'kb_token';

   export const getToken = () => localStorage.getItem(TOKEN_KEY);
   export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
   export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

   export async function apiFetch(path: string, options: RequestInit = {}) {
     const res = await fetch(`/api${path}`, {
       ...options,
       headers: {
         'Content-Type': 'application/json',
         ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
         ...(options.headers ?? {}),
       },
     });
     if (res.status === 401) {
       clearToken();
       window.location.href = '/login';   // 统一处理：过期/未登录 → 回登录页
       throw new Error('登录已过期');
     }
     if (!res.ok) {
       const body = await res.json().catch(() => ({}));
       const msg = Array.isArray(body.message) ? body.message.join('；') : (body.message ?? `请求失败 ${res.status}`);
       throw new Error(msg);
     }
     return res.json();
   }
   ```
10. **认证状态** `apps/web/src/auth/AuthContext.tsx`（最小版：user + login/logout；登录时 `setToken` + 存 user；刷新时若 token 存在，调 `/auth/me` 恢复 user）。
11. **页面**：`/login`、`/register`（表单 + 错误展示 + 成功后跳转）。
12. **路由守卫** `apps/web/src/auth/RequireAuth.tsx`：
    ```tsx
    import { Navigate } from 'react-router';
    export function RequireAuth({ children }: { children: React.ReactNode }) {
      const { user } = useAuth();
      if (!user) return <Navigate to="/login" replace />;
      return <>{children}</>;
    }
    ```
    `main.tsx` 里 `<BrowserRouter><Routes>`：`/login`、`/register` 公开；其余包 `<RequireAuth>`。
13. **验证前端链路**：注册 → 登录 → 页面显示用户信息；刷新保持登录态；手动改 localStorage 的 token（加个字符）→ 刷新 → 自动跳 /login。
14. **提交**：`feat(auth): JWT 登录 + AuthGuard + 前端认证流`。

### 验收
- [ ] 7 个 curl 用例全过（登录 200 / 错密码 401 / me 200 / 无 token 401 / 坏 token 401）
- [ ] 前端：登录、注册、路由守卫、401 自动跳转全链路可用
- [ ] 能讲清 localStorage vs httpOnly cookie 的取舍（见常见坑 3）
- [ ] 能讲清"为什么角色不放 JWT"（提示：角色会变，token 7 天才过期，改角色不实时生效）

### 常见坑
- **JWT_SECRET 没配** → 启动报 `secretOrPrivateKey must have a value`，或登录接口 500。先确认 .env 加载（M0 若没配 @nestjs/config，先 `pnpm add @nestjs/config` 并在 AppModule 引入，或预加载 dotenv，二选一）
- **401 只在某个页面处理** → 换页面就失灵。必须在 apiFetch 统一拦截（见第 9 步）
- **localStorage vs httpOnly cookie**（要能讲）：localStorage 会被 XSS 偷（任何注入脚本都能 `localStorage.getItem`）；httpOnly cookie JS 读不到、XSS 偷不了，但浏览器自动携带 → 需要防 CSRF（SameSite / CSRF token），跨域还要配 credentials。取舍：v1.0 内测、攻击面小 → localStorage 简化；**代价是必须严守"前端永远不把用户输入当 HTML 渲染"**（防 XSS 是前提）；正式开放前换 httpOnly cookie + SameSite=Lax
- **proxy 没配** → 前端 `/api` 请求 404（开发时）。配完 `pnpm dev:web` 重启 Vite 才生效

---

## 产出物清单（本周）

- [ ] `docs/learning/jwt-basics.md`、`docs/learning/nestjs-guards.md`
- [ ] `docs/design/auth-flow.md`（含 mermaid 时序图）
- [ ] 后端：LoginDto、login、AuthGuard + @Public（全局）、GET /auth/me
- [ ] 前端：apiFetch 封装、AuthContext、/login /register、RequireAuth
- [ ] vite proxy 配置

## 复盘问题（周日晚写进 docs/retro/w5.md）

1. 为什么"登录成功"只是签发一个字符串？服务端凭什么信任它？（把验签流程讲一遍）
2. 无状态 JWT 的代价是什么？用户改密码后旧 token 还有效吗？这能接受吗？
3. @Public 装饰器是怎么让全局 AuthGuard 放行的？Reflector 在这里做了什么？
4. token 存 localStorage 最大的风险是什么？什么情况下必须换 httpOnly cookie？
5. 401 拦截写在 apiFetch 而不是每个页面，好在哪？如果页面自己处理，会漏掉什么？
