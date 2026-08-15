# M1 第 4 周：密码学与注册（bcrypt + 邀请码）（2026-09 起）

## 本周目标与验收

- [ ] 目标：理解"密码为什么必须哈希"；注册接口上线——邀请码门槛 + bcrypt 存储 + DTO 校验
- [ ] 验收 1：`curl POST /auth/register` 用有效邀请码注册成功，返回不含 passwordHash
- [ ] 验收 2：同一个邀请码第二次注册返回 403（一次性）
- [ ] 验收 3：弱密码 / 坏邮箱 / 无邀请码，全部返回 400 / 403（DTO 校验生效）
- [ ] 验收 4：`npx prisma studio` 里 user.passwordHash 是 `$2b$10$...` 开头的 bcrypt 哈希，不是明文
- [ ] 验收 5：能对着笔记讲清"哈希 vs 加密"和"bcrypt 的 salt 与成本因子"

**任务安排**：工作日隔天 3h → 任务 4.1（第 1 天就做）、4.2；周末 6h → 任务 4.3。

---

## 任务 4.1 哈希 vs 加密：为什么密码必须哈希（工作日约 2h）

### 为什么
这是认证的第一块地基。不搞懂它，你会一直走在"把密码加密存进数据库"的错误道路上——这是后端新人最经典的错误。它也直接决定本周 4.3 的注册接口怎么写（bcrypt 落地）。

### 官方链接
- bcrypt npm 包：https://www.npmjs.com/package/bcrypt （看 README 的 Usage 与 API：`hash` / `compare` / cost factor；注意它是**原生模块**，安装需要预编译二进制或本地编译）
- OWASP 密码存储速查表：https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html

### 看哪部分
- bcrypt README：只看 `Usage`、`hash`/`compare` 签名和 cost factor 说明，别读源码
- OWASP：只看 "bcrypt" 那一小节（为什么必须用"慢哈希"），其余页面扫一眼即可
- 不用看：Blowfish 算法细节、其他语言的实现

### 怎么学（动手实验，别只看）
1. 建实验目录（不污染正式仓库）：
   ```bash
   mkdir -p /tmp/pw-lab && cd /tmp/pw-lab
   pnpm init -y
   pnpm add bcrypt
   ```
2. 写 `lab.ts` 验证三个事实：
   ```ts
   import bcrypt from 'bcrypt';
   const h1 = await bcrypt.hash('Passw0rd', 10);
   const h2 = await bcrypt.hash('Passw0rd', 10);
   console.log('h1:', h1);
   console.log('h2:', h2);
   console.log('同密码两次哈希相同吗？', h1 === h2);                  // false——盐不同
   console.log('compare 正确密码:', await bcrypt.compare('Passw0rd', h1)); // true
   console.log('compare 错误密码:', await bcrypt.compare('wrong', h1));    // false
   ```
   `npx tsx lab.ts`，观察两次哈希输出**完全不同**（盐随机），但 compare 都能验证通过。
3. 验证"慢"：把 cost 从 10 改到 12、14，用 `console.time` 量单次 hash 耗时（10 约 50~100ms，14 可能 1s+）。记住这个手感。
4. **写笔记** `docs/learning/password-hashing.md`，必须覆盖：
   - 哈希 vs 加密的区别（一句话版：加密可逆、要密钥、用于"读回数据"；哈希不可逆、单向、用于"验证"）
   - 为什么密码不能加密存（解密密钥泄露 = 全部密码泄露；服务端根本不需要知道明文，只需要验证）
   - 为什么不能直接用 SHA-256（太快，GPU 每秒几十亿次暴力尝试；彩虹表预计算）
   - bcrypt 的三件事：自动生成随机盐（salt）、盐嵌在哈希字符串里（`$2b$10$<salt><hash>`，**不需要单独存一列**）、成本因子 2^cost 轮迭代
   - 本项目决策：cost = 10（官方默认，约 100ms 量级；12 更安全但注册登录各慢一档，v1.0 取 10）

### 怎么做（项目内）
本周不写业务代码，实验留在 /tmp。但**顺手把依赖装进正式项目**（周末 4.3 直接用）：
```bash
cd apps/server
pnpm add bcrypt
pnpm add -D @types/bcrypt
```
若安装报错（原生模块编译失败），看"常见坑"第 4 条。

### 验收
- 能一句话讲清哈希 vs 加密；能解释"为什么 SHA-256 不适合存密码"
- 能指着 `$2b$10$...` 说出每一段的含义（版本 / 成本因子 / 盐 / 哈希）
- lab.ts 两次 hash 输出不同、compare 结果正确的输出截图留在笔记里

### 常见坑
- **用加密代替哈希**：把密码 AES 加密存库——解密密钥一泄露全完，而且违背"服务端不需要知道明文"原则
- **用 MD5/SHA-256 直接哈希**：快哈希 = 可被 GPU 暴力破解；必须用慢哈希（bcrypt / scrypt / argon2）
- **把盐单独建一列存**：bcrypt 的盐已嵌在哈希串里，compare 时会自动提取，不用也不该单独存
- **bcrypt 原生模块装不上**：Node 大版本太新（23/24 刚发布时）可能没有预编译二进制，报 `node-pre-gyp` 错误。对策：`nvm use 20`（项目 `.node-version` 固定 20/22）；还不行就临时用 `bcryptjs`（纯 JS、API 一致、略慢），概念完全一样

---

## 任务 4.2 DTO 校验与 class-validator（工作日约 1.5h）

### 为什么
注册接口是第一个"接受用户输入"的接口。**所有用户输入都不可信**——邮箱格式、密码强度、字段注入全在这一层挡掉。M0 已在 main.ts 配了 `ValidationPipe({ whitelist: true })`，本周把它讲透并用于注册。

### 官方链接
- NestJS Validation 章节：https://docs.nestjs.com/techniques/validation （看 ValidationPipe、whitelist、内置校验装饰器）
- class-validator 装饰器清单：https://github.com/typestack/class-validator （只看常用：`@IsEmail` `@MinLength` `@Matches` `@IsEnum` `@IsOptional`）
- class-transformer：https://github.com/typestack/class-transformer （只需知道 `@Transform` 能改值，如转小写）

### 看哪部分
- 必看：ValidationPipe 的 `whitelist` 与 `forbidNonWhitelisted` 的区别
- 跳过：自定义 Pipe、自定义校验器（进阶，M6 再碰）；class-validator 的 advanced decorators

### 怎么学
1. 确认项目里依赖齐全：
   ```bash
   cd apps/server
   pnpm add class-validator class-transformer
   ```
   （ValidationPipe 底层依赖 class-transformer 把普通对象转成 DTO 实例——不装会运行时报错）
2. 在 `apps/server/src` 写一个临时实验 controller，挂一个带校验的 DTO，用 curl 分别发"缺字段 / 多字段 / 坏格式"三种请求，观察 400 响应体和"多字段被剔除"的行为：
   ```bash
   curl -X POST http://localhost:3000/exp -H 'Content-Type: application/json' \
     -d '{"email":"not-an-email","password":"123","hack":"x"}'
   ```
3. **写笔记** `docs/learning/dto-validation.md`：
   - DTO 是什么（Data Transfer Object：接口的"输入合同"）
   - ValidationPipe 全流程：请求体 → class-transformer 转 DTO 实例 → class-validator 校验 → 失败抛 400（BadRequestException）→ 成功才进 handler
   - `whitelist: true` = 剔除 DTO 里没声明的字段（防字段注入）；`forbidNonWhitelisted` 更严格（多字段直接报错）
   - 校验失败响应体长什么样（`message` 是错误数组）——前端要按这个格式解析

### 怎么做（项目内）
把注册 DTO 的**草稿**写进笔记（周末 4.3 落地成代码）：
```ts
// apps/server/src/auth/dto/register.dto.ts（4.3 正式创建）
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class RegisterDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsEmail({}, { message: '邮箱格式不正确' })
  email: string;

  @MinLength(8, { message: '密码至少 8 位' })
  @Matches(/[a-zA-Z]/, { message: '密码需包含字母' })
  @Matches(/\d/, { message: '密码需包含数字' })
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  name?: string;

  @IsString()
  @MinLength(6, { message: '邀请码格式不正确' })
  inviteCode: string;
}
```
自己逐行问一遍：每个装饰器在挡什么？为什么 email 要转小写？

### 验收
- 能讲清 whitelist 的原理（转 DTO 实例时丢弃未声明字段）和 forbidNonWhitelisted 的区别
- 注册 DTO 草稿设计完成，能说出每个校验规则的用途
- 实验接口的三种错误请求都返回了预期的 400

### 常见坑
- **忘装 class-transformer** → ValidationPipe 运行时报错，接口全 500
- **校验失败默认 400 的 message 是数组**：前端要 `Array.isArray(message) ? message.join('；') : message`
- **@Transform 不生效**：确认装饰器来自 class-transformer 且请求被全局 ValidationPipe 处理
- **email 不转小写**：`User@X.com` 和 `user@x.com` 会被当成两个账号（unique 约束区分大小写）

---

## 任务 4.3（周末 6h）注册接口 + 邀请码

### 为什么
把前两个概念任务落成项目代码：这是 M1 的第一道门（注册），也第一次用到**事务**和**并发安全**——这两样是后端面试必问、也是 AI 代写时最容易写错的地方。邀请码机制同时落地了 PLAN 决策 #6（v1.0 不做公开注册，用小圈子邀请制挡垃圾账号）。

### 官方链接
- Prisma 事务：https://www.prisma.io/docs/orm/prisma-client/queries/transactions （看 interactive transaction `$transaction(async (tx) => ...)`）
- Prisma updateMany：https://www.prisma.io/docs/orm/reference/prisma-client-reference#updateMany （看条件更新 + 返回 count）

### 看哪部分
- 事务页：只看 "Interactive transactions" 小节，其余（批处理、批量操作）跳过
- updateMany 参考：只看方法签名 + 返回的 `count` 字段，别读参数全表

### 怎么学
4.3 是"应用课"：概念已在 4.1/4.2 消化。动手写代码，卡住时回查上面链接和笔记；写完逐条过"验收"清单，并用"常见坑"自查。

### 怎么做（命令级，照顺序执行）

1. **schema 新增 InviteCode 表**（`apps/server/prisma/schema.prisma`）：
   ```prisma
   model InviteCode {
     id        String    @id @default(uuid())
     code      String    @unique
     expiresAt DateTime
     usedAt    DateTime?
     createdBy String
     createdAt DateTime  @default(now())
   }
   ```
   迁移：
   ```bash
   cd apps/server
   npx prisma migrate dev --name invite-codes
   ```
2. **邀请码生成脚本** `apps/server/scripts/gen-invites.ts`（管理员预生成，跑一次出一批）：
   ```ts
   import { PrismaClient } from '@prisma/client';
   import { randomBytes } from 'node:crypto';

   const prisma = new PrismaClient();
   const count = Number(process.argv[2] ?? 5);
   const days = Number(process.argv[3] ?? 30);

   async function main() {
     const codes = Array.from({ length: count }, () => randomBytes(6).toString('hex'));
     await prisma.inviteCode.createMany({
       data: codes.map((code) => ({
         code,
         createdBy: 'admin',
         expiresAt: new Date(Date.now() + days * 86_400_000),
       })),
     });
     console.log(`生成 ${count} 个邀请码（有效期 ${days} 天）：`);
     console.log(codes.join('\n'));
   }

   main().finally(() => prisma.$disconnect());
   ```
   `apps/server/package.json` 加脚本：
   ```json
   "gen:invites": "tsx scripts/gen-invites.ts"
   ```
   运行（记下输出的码，测试和演示要用）：
   ```bash
   pnpm --filter server gen:invites -- 3
   ```
3. **创建 DTO**：`apps/server/src/auth/dto/register.dto.ts`（内容用任务 4.2 草稿）。
4. **AuthService.register**（`apps/server/src/auth/auth.service.ts`）——核心是事务 + 原子消耗：
   ```ts
   async register(dto: RegisterDto) {
     const email = dto.email.toLowerCase();
     return this.prisma.$transaction(async (tx) => {
       // 原子消耗邀请码：只更新"未使用且未过期"的行
       const used = await tx.inviteCode.updateMany({
         where: { code: dto.inviteCode, usedAt: null, expiresAt: { gt: new Date() } },
         data: { usedAt: new Date() },
       });
       if (used.count === 0) throw new ForbiddenException('邀请码无效、已使用或已过期');

       const exists = await tx.user.findUnique({ where: { email } });
       if (exists) throw new ConflictException('该邮箱已注册');

       const passwordHash = await bcrypt.hash(dto.password, 10);
       return tx.user.create({
         data: { email, passwordHash, name: dto.name },
         select: { id: true, email: true, name: true, createdAt: true }, // ← 绝不返回 passwordHash
       });
     });
   }
   ```
5. **AuthController**：`POST /auth/register` 调 service。（本周还没有全局 AuthGuard，注册接口天然公开；下周加全局守卫时给注册/登录打 `@Public()`。）
6. **验证（curl 全链路）**：
   ```bash
   CODE=<刚生成的邀请码>
   curl -i -X POST http://localhost:3000/auth/register \
     -H 'Content-Type: application/json' \
     -d "{\"email\":\"admin@test.com\",\"password\":\"Passw0rd\",\"name\":\"管理员\",\"inviteCode\":\"$CODE\"}"
   # 期望 201 + 用户 JSON（无 passwordHash）
   curl -i -X POST http://localhost:3000/auth/register \
     -H 'Content-Type: application/json' \
     -d "{\"email\":\"hacker@test.com\",\"password\":\"Passw0rd\",\"inviteCode\":\"$CODE\"}"
   # 期望 403：邀请码已使用
   curl -i -X POST http://localhost:3000/auth/register \
     -H 'Content-Type: application/json' \
     -d '{"email":"bad","password":"123","inviteCode":"aaaaaa"}'
   # 期望 400：DTO 校验（坏邮箱 + 弱密码）
   ```
   `npx prisma studio` 打开 http://localhost:5555：确认 InviteCode.usedAt 已写入、User.passwordHash 是 `$2b$10$...`。
7. **并发验证（可选但推荐）**：开两个终端同时用同一个码注册，只有一个 201，另一个 403。没有并发工具也行——把原理讲一遍即可（见验收第 3 条）。
8. **加分项（可选）**：注册接口限流，防批量注册：
   ```bash
   pnpm add @nestjs/throttler
   ```
   `app.module.ts` 里 `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }])`，注册接口加 `@UseGuards(ThrottlerGuard)`。60 秒内同一 IP 最多 10 次注册。写进笔记：为什么登录/注册接口要限流（撞库、批量注册、短信炸弹同理）。
9. **提交**：commit 信息如 `feat(auth): 邀请码注册（bcrypt + 事务）`。

### 验收
- [ ] curl 四个用例全部符合预期（201 / 403 重复码 / 400 坏输入 / 403 无码）
- [ ] prisma studio：passwordHash 是 bcrypt 哈希；usedAt 已写入
- [ ] 能讲清：**为什么"先查邀请码再用"是错的**（读-改-写竞态：两个并发请求都读到未使用 → 都通过 → 码被用两次）；`updateMany` 条件更新为什么是原子的（数据库层面单条 `UPDATE ... WHERE`，行锁保证只有一个请求更新成功，count 返回 0 的那个就是输家）
- [ ] 能讲清：为什么"消耗邀请码 + 创建用户"要包在一个事务里（要么都成功要么都回滚，不会出现"用户建了但码没消耗"的脏数据）

### 常见坑
- **读-改-写消耗邀请码** → 并发下码被重复使用。必须用 `updateMany` 条件更新（或 `SELECT ... FOR UPDATE` 行锁）
- **忘了事务** → 用户创建成功但邀请码没消耗（或反之），出现脏数据
- **`bcrypt.hash` 忘 await** → 存进去的是 `[object Promise]`，登录永远失败。写完 curl 一遍注册
- **直接 return user** → passwordHash 泄漏给前端。凡返回用户，一律显式 `select` 安全字段

---

## 产出物清单（本周）

- [ ] `docs/learning/password-hashing.md`
- [ ] `docs/learning/dto-validation.md`
- [ ] InviteCode 表 + migration
- [ ] `apps/server/scripts/gen-invites.ts` + `gen:invites` 脚本
- [ ] `RegisterDto` + `POST /auth/register`（事务 + 原子消耗）
- [ ] （可选）@nestjs/throttler 注册限流
- [ ] 4.3 的 curl 验证输出贴进笔记或 retro

## 复盘问题（周日晚写进 docs/retro/w4.md）

1. 哈希和加密的区别，能用一句话讲清吗？"加密可逆、哈希不可逆"够不够？
2. 你会怎么跟别人解释"为什么 SHA-256 不适合存密码"和"bcrypt 的成本因子"？
3. 邀请码的并发消耗，`updateMany` 为什么能防竞态？如果不用它，还有什么方案（提示：行锁）？
4. 注册接口的 DTO 里，每个装饰器挡的是哪种脏数据/攻击？
5. 下周学 JWT——你觉得"登录后服务端怎么记住你是谁"有哪几种做法？各有什么问题？
