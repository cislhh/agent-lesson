# M2 第 7 周：文件上传与文档状态机

## 本周目标与验收

- [ ] 目标：理解 HTTP 文件上传（multipart/form-data）与 multer；文档状态机设计定稿并落库；`POST /documents/upload` 返回 documentId
- [ ] 验收 1：`curl` 上传一个 `.md` 文件，返回 `{ documentId: "..." }`，数据库里出现一条 `PENDING` 记录
- [ ] 验收 2：上传 `.txt`、无扩展名文件、超过 2MB 的文件，都被拒绝并返回明确错误
- [ ] 验收 3：合上文档能画出 multipart 请求体结构；能讲清状态机四态与失败兜底

**任务安排**：工作日隔天 3h → 任务 7.1、7.2；周末 6h → 任务 7.3。

---

## 任务 7.1 HTTP 文件上传原理：multipart/form-data（工作日约 1.5h）

### 为什么
这是全项目第一个"带二进制数据"的接口。不懂协议，multer 报错时你连在查什么都不知道；懂协议，配置、排错、面试全都有据可依。

### 官方链接
- MDN HTTP 请求消息（看"请求行 / 请求头 / 请求体"三部分）：https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Messages
- multipart/form-data 规范（RFC 7578，只看概念部分）：https://datatracker.ietf.org/doc/html/rfc7578
- MDN POST 方法：https://developer.mozilla.org/zh-CN/docs/Web/HTTP/Methods/POST

### 看哪部分
- HTTP Messages：只搞懂"一个 HTTP 请求 = 请求行 + 请求头 + 空行 + 请求体"
- RFC 7578：知道 multipart 用 boundary 分隔多个 part，每个 part 带 `Content-Disposition`（含 name / filename）和 `Content-Type`
- 不看：完整规范细节、编码算法

### 怎么学
1. 用 `curl -v` 亲眼看到 multipart 长什么样（本周最重要的一个动作）：
   ```bash
   echo "# 测试" > /tmp/test.md
   curl -v -F "file=@/tmp/test.md" -F "spaceId=xxx" http://localhost:3000/documents/upload
   ```
   `-v` 会打印完整请求，重点看两处：
   - 请求头 `Content-Type: multipart/form-data; boundary=----WebKitFormBoundaryxxxx`
   - 请求体里 `Content-Disposition: form-data; name="file"; filename="test.md"` 和 `Content-Type: text/markdown`
2. 浏览器 DevTools → Network → 选中上传请求 → Payload，对比 curl 输出，确认两边结构一致。
3. 写进笔记 `docs/learning/http-upload-multer.md`：画出 multipart 请求体骨架（boundary / Content-Disposition / 文件字节），并回答"为什么文件上传不用 JSON"。

### 验收
- 能默写出一个 multipart 请求体的结构（boundary 起什么作用、每个 part 有哪些头）
- 能解释"为什么文件上传不用 JSON"：JSON 装二进制要 base64 编码，体积 +33%、不能流式；multipart 直接传原始字节，还能一个请求同时带多个字段 + 多个文件

### 常见坑
- 只看文档没看真实请求体——**必须用 `curl -v` 看一次**，看过的和没看过的是两种理解深度
- 把 `Content-Type: application/json` 和 `multipart/form-data` 混为一谈——它们是两种完全不同的请求体格式，multer 只认后者

---

## 任务 7.2 状态机：为什么文档处理是异步的（工作日约 1.5h）

### 为什么
入库管道要调外部 embedding API，一篇文档几十个分片要跑几十秒到几分钟。HTTP 请求不能等这么久（浏览器/网关会超时，体验也差）。所以"上传"和"处理"必须解耦——这就是状态机存在的理由。

### 怎么学
1. 画状态图（写进 `docs/design/ingestion-pipeline.md`，用 mermaid）：
   ```mermaid
   stateDiagram-v2
     [*] --> PENDING: 上传成功（原文已入库）
     PENDING --> PROCESSING: 管道开始（清洗/分片/嵌入/入库）
     PROCESSING --> INDEXED: 全部成功
     PROCESSING --> FAILED: 任一步异常
     FAILED --> PROCESSING: 重新处理（重传/重建）
   ```
2. 做两个心智实验：
   - **同步处理会怎样**：上传接口里 `await` 完整管道 → 一次请求 60 秒，浏览器转圈、nginx 超时、前端完全不知道进度。
   - **没有 FAILED 会怎样**：管道中途崩溃（embedding API 超时），文档永远停在 PROCESSING，前端永远转圈，用户以为卡了。
3. 回答三个问题（写进笔记）：
   - 为什么要有 `errorMessage` 字段而不是只在日志里？——状态要"用户可见"，失败要"可诊断"：列表页直接展示失败原因，不用翻服务器日志
   - 处理中进程崩溃，文档停在 PROCESSING 怎么办？——M2 的兜底是"重新上传/重传触发重建"（11.3 的更新接口会重走管道）；"启动时自动把卡住的 PROCESSING 重置为 PENDING"留到 M6
   - 前端怎么知道处理完了？——轮询状态接口（week-11 实现，先记住方向）

### 验收
- 能画出四态转换图，能解释"为什么上传和处理必须解耦"
- 能解释"没有 FAILED 兜底"会造成什么真实后果

### 常见坑
- 把状态机画成"流程图"——状态机的关键是**事件驱动转移**（什么事件导致什么转移），不是步骤顺序
- 忘了失败状态——最经典的线上事故就是"永远 PROCESSING"

---

## 任务 7.3（周末 6h）上传接口落地：multer + 状态机

### 为什么
把 7.1/7.2 变成真实代码。本周只做"入口 + 状态机骨架"，分片/嵌入是 8-10 周的事——**每周末任务只往前走一步，别贪多**。只收 .md/.markdown 是硬约束（PLAN §3：多格式解析 Word/PDF 已砍到 v1.1）。

### 官方链接
- NestJS 文件上传（FileInterceptor）：https://docs.nestjs.com/techniques/file-upload
- multer 选项（limits / fileFilter）：https://github.com/expressjs/multer
- Node crypto（sha256，本周顺带用，week-11 幂等正式用）：https://nodejs.org/api/crypto.html

### 看哪部分
- NestJS：只看 "File upload" 的 basic example 和 "Validations" 两节
- multer：只看 `limits` 和 `fileFilter` 两个选项的说明

### 怎么做（命令级）

1. **确认依赖**（NestJS 项目默认已装 `@nestjs/platform-express`，检查；缺就装）：
   ```bash
   cd apps/server
   pnpm add @nestjs/platform-express multer
   pnpm add -D @types/multer
   ```
2. **schema 迁移：给 Document 加失败原因字段**（M0/M1 的 schema 里还没有）：
   ```prisma
   model Document {
     // ... 已有字段 ...
     status       DocStatus?  // 保持现有定义
     errorMessage String?     // 新增：失败原因。注意——enum 只能表达"哪几个状态"，表达不了"为什么失败"，必须单独字段
   }
   ```
   执行：
   ```bash
   npx prisma migrate dev --name document-error-message
   ```
3. **上传 DTO**：`documents/dto/upload-document.dto.ts`（multipart 里的普通表单字段走 DTO）：
   ```typescript
   export class UploadDocumentDto {
     spaceId!: string; // 目标空间 id（M1 鉴权已能拿到当前用户，配合校验该空间的成员权限）
   }
   ```
4. **Controller：`POST /documents/upload`**（`documents.controller.ts`）：
   ```typescript
   @Post("upload")
   @UseInterceptors(
     FileInterceptor("file", {
       limits: { fileSize: 2 * 1024 * 1024 }, // 2MB，超限 NestJS 自动映射成 413
       fileFilter: (_req, file, cb) => {
         const ext = path.extname(file.originalname).toLowerCase();
         const okExt = [".md", ".markdown"].includes(ext);
         const okMime = ["text/markdown", "text/plain"].includes(file.mimetype);
         if (okExt && okMime) return cb(null, true);
         cb(new BadRequestException("仅支持 .md / .markdown 文件"), false);
       },
     }),
   )
   upload(
     @UploadedFile() file: Express.Multer.File,
     @Body() dto: UploadDocumentDto,
   ) {
     return this.documentsService.upload(file, dto);
   }
   ```
   **双校验为什么必须**：mimetype 是客户端声明的、可以伪造（很多工具上传 .md 时给 `application/octet-stream`）；扩展名才是硬条件，mimetype 只做辅助。
5. **Service：`upload()` 的骨架**（`documents.service.ts`）：
   ```typescript
   import { createHash } from "node:crypto";

   async upload(file: Express.Multer.File, dto: UploadDocumentDto) {
     const fileName = this.fixFileName(file);           // 见坑 1：修中文乱码
     const content = file.buffer.toString("utf8");
     const checksum = createHash("sha256").update(content).digest("hex");
     // TODO(week-11): 幂等——先按 (spaceId, checksum) 查重，命中返回 { duplicate: true, documentId }

     const doc = await this.prisma.document.create({
       data: {
         spaceId: dto.spaceId,
         title: fileName,
         sourcePath: fileName,
         content,
         checksum,
         status: "PENDING",
       },
     });

     void this.processDocument(doc.id); // 后台异步处理，不阻塞响应
     return { documentId: doc.id };
   }

   private fixFileName(file: Express.Multer.File) {
     // multer 对非 ASCII 文件名按 latin1 解码，中文文件名会乱码，这里修正
     return Buffer.from(file.originalname, "latin1").toString("utf8");
   }
   ```
6. **`processDocument()` 本周的桩**（真实管道 week-08/09/10 逐步替换）：
   ```typescript
   async processDocument(documentId: string) {
     try {
       await this.prisma.document.update({
         where: { id: documentId },
         data: { status: "PROCESSING" },
       });
       // TODO(week-08): 清洗 + 分片 → 写 chunks（embedding 先 NULL）
       // TODO(week-09): 嵌入 → 填 embedding
       // TODO(week-10): raw SQL 入库 + HNSW 索引
       await this.prisma.document.update({
         where: { id: documentId },
         data: { status: "INDEXED" },
       });
     } catch (err) {
       await this.prisma.document.update({
         where: { id: documentId },
         data: { status: "FAILED", errorMessage: (err as Error).message },
       });
     }
   }
   ```
   **关键点**：`void this.processDocument(...)` 不 await——响应立即返回 documentId，管道在后台跑。这是状态机存在的前提（7.2 的心智实验 1）。
7. **列表与详情接口**（week-11 前端要用，先给）：
   - `GET /documents?spaceId=xxx` → 文档列表（含 status / errorMessage / createdAt）
   - `GET /documents/:id` → 单篇（含状态）
8. **curl 验收**：
   ```bash
   # 成功
   echo "# 测试" > /tmp/test.md
   curl -X POST http://localhost:3000/documents/upload \
     -H "Authorization: Bearer <M1 的登录 token>" \
     -F "file=@/tmp/test.md" -F "spaceId=<你的spaceId>"
   # → {"documentId":"..."}

   # 拒绝 .txt
   echo "hi" > /tmp/test.txt
   curl -X POST http://localhost:3000/documents/upload \
     -H "Authorization: Bearer <token>" \
     -F "file=@/tmp/test.txt" -F "spaceId=<你的spaceId>"
   # → 400 Bad Request：仅支持 .md / .markdown 文件

   # 拒绝超大文件（生成 3MB）
   head -c 3145728 /dev/zero > /tmp/big.md
   curl -X POST http://localhost:3000/documents/upload \
     -H "Authorization: Bearer <token>" \
     -F "file=@/tmp/big.md" -F "spaceId=<你的spaceId>"
   # → 413 Payload Too Large
   ```
   `psql` / Prisma Studio 确认：`Document` 表出现记录，`status` 从 PENDING 走到 INDEXED（本周桩秒完成，正常）。
9. **前端最小验证**（本周只做最小版，完整上传页 week-11 重做）：
   ```typescript
   const input = document.createElement("input");
   input.type = "file";
   input.onchange = async () => {
     const fd = new FormData();
     fd.append("file", input.files![0]);
     fd.append("spaceId", "<你的spaceId>");
     const res = await fetch("http://localhost:3000/documents/upload", {
       method: "POST",
       headers: { Authorization: `Bearer ${token}` },
       body: fd, // 不要手动设置 Content-Type！浏览器自动带 boundary
     });
     console.log(await res.json());
   };
   input.click();
   ```
   在 `apps/web` 里临时挂个按钮验证即可。

### 验收
- curl 三种场景（成功 / 类型拒绝 / 超限拒绝）全部符合预期
- DB 里文档记录状态流转可见；`documentId` 返回正确
- 前端临时按钮上传成功，DevTools Network 面板能看到 multipart 请求体

### 常见坑
1. **中文文件名乱码**：multer 按 latin1 解码 `originalname`，必须用 `Buffer.from(name, "latin1").toString("utf8")` 修正，否则 title 和 sourcePath 全是乱码
2. **只信 mimetype 被骗**：部分拖拽/工具上传 .md 时 mimetype 是 `application/octet-stream`——扩展名是硬条件，mimetype 只是辅助
3. **FormData 字段名不一致**：前端 `fd.append("file", ...)` 的字段名必须与后端 `FileInterceptor("file", ...)` 一致，否则 `@UploadedFile()` 拿到 undefined，接口报 400
4. **手动设置 Content-Type**：fetch 上传 FormData 时不要手动设 `Content-Type: multipart/form-data`——浏览器会自动生成带 boundary 的正确值，手动设反而报 "Unexpected end of form"
5. **超限返回 413 而不是 400**：multer 的 `LIMIT_FILE_SIZE` 在 NestJS 里自动映射成 413 Payload Too Large，前端要区分处理
6. **忘了后台处理**：如果 `await this.processDocument(...)` 而不是 `void`，上传请求会一直挂着直到管道跑完——本周桩快没感觉，week-09 嵌入一慢立刻暴露
7. **没有 FAILED 兜底**：catch 必须捕获并写 `errorMessage`，否则文档永远 PROCESSING

---

## 产出物清单（本周）

- [ ] `docs/learning/http-upload-multer.md`（multipart 结构图 + 为什么不用 JSON）
- [ ] `docs/design/ingestion-pipeline.md`（开始写：状态机 mermaid 图 + 管道概览）
- [ ] schema 迁移：`Document.errorMessage`
- [ ] `POST /documents/upload`（双校验 + 2MB 限制 + 返回 documentId）+ `GET /documents` / `GET /documents/:id`
- [ ] `processDocument()` 桩（PROCESSING → INDEXED/FAILED）
- [ ] 前端临时上传按钮（最小验证）
- [ ] curl 三种场景的验证记录（截图存 docs/retro/）

## 复盘问题（周日晚写进 docs/retro/w7.md）

1. 能默画出 multipart 请求体吗？boundary 起什么作用？
2. 为什么 mimetype 不可信？双校验的硬条件是哪个？
3. 状态机四态各在什么事件下转移？没有 FAILED 会发生什么？
4. 上传接口返回 documentId 而不是"处理完成"——这个设计决策的动机是什么？week-11 前端轮询会怎么用它？
