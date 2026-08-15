# M2 第 11 周：幂等 + 前端上传页 + M2 验收

## 本周目标与验收

- [ ] 目标：checksum 幂等（重复上传识别 + 整篇重建更新）；前端上传页（拖拽 + 进度）+ 文档列表（状态徽章 + 失败原因）+ 轮询；M2 全部验收标准通过 + 复盘录屏
- [ ] 验收 1：重复上传同一文件 → 提示"已存在"，数据库不新增记录（chunks 行数不变）
- [ ] 验收 2：浏览器里完成"拖拽 → 进度条 → 状态从 PENDING 走到 INDEXED → 列表徽章变绿"全流程
- [ ] 验收 3：上传一个非 .md 文件 → 列表显示 FAILED 徽章 + 失败原因
- [ ] 验收 4：M2 验收清单（README）逐条通过，录屏 + 复盘提交

**任务安排**：工作日隔天 3h → 任务 11.1、11.2；周末 6h → 任务 11.3。

---

## 任务 11.1 概念：幂等、checksum 与"整篇重建"决策（工作日约 1.5h）

### 为什么
重复上传是真实高频场景（手滑、双开、同步工具重传）。幂等是后端基本功：**同一个操作执行多少次，结果都一样**。还有 PLAN §3 的砍掉项"增量索引"——为什么 v1.0 用整篇重建，本周讲透。

### 官方链接
- Node crypto（sha256）：https://nodejs.org/api/crypto.html
- PLAN.md §3 砍掉清单（"增量索引"的补学说明）——先读

### 怎么学
1. **checksum 是什么**：对内容算一个固定长度的指纹（sha256），内容一变指纹就变：`createHash("sha256").update(content).digest("hex")`。
2. **它能识别什么、不能识别什么**：
   - 能：同一份文件（内容逐字节相同）重复上传 → checksum 相同 → 拒绝重复入库
   - 不能：内容"相似"（改了标题、加了空格）→ checksum 完全不同 → 识别不了——**checksum 是"完全相同"检测器，不是"相似"检测器**（相似检测是向量的事，M3 才做）
3. **为什么对"原始内容"算 checksum**（设计取舍）：对原始字节算，清洗函数怎么改都不会误判"同一份文件"；代价是"同一内容两种排版"（\r\n vs \n）会被当两份——接受，v1.0 场景里重复上传几乎都是逐字节相同
4. **更新策略：删旧 chunks，整篇重建**：
   - 流程：上传新版本 → 校验 checksum（不同才算更新）→ 删掉该文档所有旧 chunks → 重新清洗/分片/嵌入/入库 → 更新 checksum 和 updatedAt
   - **为什么不做增量索引（PLAN §3 砍掉项，v1.1 再补）**：
     - 小圈子量级：几百篇文档，整篇重建也就几十秒，用户体验无感
     - 增量同步的真实成本：变更追踪（哪一段改了）、局部重嵌（改一段要重嵌哪几片）、引用一致性（旧分片 id 失效，M4 的引用溯源要处理）——**复杂度远超收益**
     - 砍掉 ≠ 不学：能讲清楚"为什么砍"本身就是学习点，比"会做增量"更值钱
5. 写进笔记 `docs/learning/idempotency-polling.md`。

### 验收
- 能解释"checksum 为什么识别不了相似内容"
- 能讲清"整篇重建 vs 增量索引"的取舍，以及为什么 v1.0 选前者（小圈子量级 + 增量复杂度）

### 常见坑
- 期望 checksum 能去重"差不多"的文件——它做不到，别设计错预期
- 对清洗后的内容算 checksum——清洗逻辑一改，同一份文件就"变了"；对原始内容算更稳

---

## 任务 11.2 概念：前端上传与状态轮询（工作日约 1.5h）

### 为什么
前端要"体验完整"：进度、状态、失败原因都要让用户看得见。本周学的两个点（上传进度、轮询）是前端接异步后端的标准动作，也是 M5 上 TanStack Query 前的"痛点预习"。

### 官方链接
- MDN 拖拽上传（Drag and Drop）：https://developer.mozilla.org/zh-CN/docs/Web/API/HTML_Drag_and_Drop_API
- MDN XMLHttpRequest 上传进度：https://developer.mozilla.org/zh-CN/docs/Web/API/XMLHttpRequest/upload
- MDN setInterval：https://developer.mozilla.org/zh-CN/docs/Web/API/setInterval

### 看哪部分
- 拖拽：只看 dragover / drop 事件和 preventDefault
- XHR：只看 `upload.onprogress` 的 `loaded / total`
- setInterval：只看基本用法和 clearInterval 清理

### 怎么学
1. **为什么进度用 XHR 而不是 fetch**：`fetch` 没有 `upload.onprogress`（上传进度要手写 ReadableStream 包装，很麻烦）；`XMLHttpRequest` 原生就有 `xhr.upload.onprogress`。**简单场景用 XHR 是对的**（axios 内部也是 XHR）。
2. **"上传 100%" ≠ "处理完成"**：进度条走的是"文件字节上传"，100% 只是文件到了服务器；文档还要走 PENDING → PROCESSING → INDEXED——**这是两段进度，前端必须分开呈现**（进度条 + 状态徽章）。
3. **为什么轮询而不是 SSE/WebSocket**：
   - 轮询（setInterval 每 2s 拉一次列表）：最简单，两个接口就够，对"文档状态"这种低频变化完全够用
   - SSE/WebSocket：服务端主动推送，更省流量更实时，但要维护连接和断线重连——**SSE 是 M4 流式问答的核心学习点，到时候专门学，这里不提前用**
   - 判断标准：状态变化频率低 + 容忍几秒延迟 → 轮询；实时性要求高 → SSE/WS
4. **为什么 M5 才上 TanStack Query**：轮询涉及缓存、竞态、请求取消，TanStack Query 把这些封装好了——但你现在要亲手写一遍 setInterval + 清理 + 竞态处理，**先体会痛点，M5 用库时才知道它在解决什么**。
5. 补进笔记 `docs/learning/idempotency-polling.md`。

### 验收
- 能解释"为什么上传进度用 XHR 而不是 fetch"、"进度 100% 和 INDEXED 的区别"
- 能解释"这里为什么轮询而不是 SSE"、"为什么 M5 才上 TanStack Query"

### 常见坑
- 轮询不清理：`setInterval` 忘 `clearInterval` → 组件卸载后还在请求（内存泄漏 + 多余请求）
- 拖拽不 `preventDefault`：拖文件进窗口浏览器默认打开文件，页面跳走
- 一直轮询：所有文档都终态了还在每 2s 请求——应该"有 PROCESSING/PENDING 才轮询，全终态就停"

---

## 任务 11.3（周末 6h）幂等 + 前端完成 + M2 端到端验收

### 为什么
最后一块拼图：把 11.1/11.2 落地，然后**逐条过 M2 验收清单**。本周结束 = M2 里程碑完成。

### 怎么做（命令级）

1. **后端幂等**（`documents.service.ts` 的 upload 里补上查重）：
   ```typescript
   const existing = await this.prisma.document.findFirst({
     where: { spaceId: dto.spaceId, checksum },
   });
   if (existing) {
     return { documentId: existing.id, duplicate: true }; // 不重新入库
   }
   // ...创建新文档（原逻辑），duplicate: false
   ```
   前端对应处理 `duplicate: true` → 提示"该文档已存在，未重复入库"。
2. **更新接口（整篇重建）**：
   ```typescript
   // PUT /documents/:id —— 重新上传，替换内容
   async updateDocument(id: string, file: Express.Multer.File) {
     const fileName = this.fixFileName(file);
     const content = file.buffer.toString("utf8");
     const checksum = createHash("sha256").update(content).digest("hex");
     const existing = await this.prisma.document.findUnique({ where: { id } });
     if (existing!.checksum === checksum) return { updated: false }; // 内容没变，跳过重建

     await this.prisma.document.update({
       where: { id },
       data: { content, checksum, status: "PROCESSING" },
     });
     await this.prisma.chunk.deleteMany({ where: { documentId: id } }); // 删旧 chunks
     void this.processDocument(id); // 重建：清洗→分片→嵌入→入库→INDEXED
     return { updated: true };
   }
   ```
   这就是"整篇重建"决策的落地代码——旧分片删光，全部重来。
3. **前端上传页**（`apps/web/src/pages/Upload.tsx`，week-07 的临时按钮升级为正式页）：
   ```typescript
   function Upload() {
     const [progress, setProgress] = useState(0);
     const [result, setResult] = useState<{ documentId: string; duplicate: boolean } | null>(null);

     const upload = (file: File) => {
       const fd = new FormData();
       fd.append("file", file);
       fd.append("spaceId", currentSpaceId);
       const xhr = new XMLHttpRequest();
       xhr.open("POST", "/api/documents/upload");
       xhr.setRequestHeader("Authorization", `Bearer ${token}`);
       xhr.upload.onprogress = (e) => {
         if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
       };
       xhr.onload = () => setResult(JSON.parse(xhr.responseText));
       xhr.send(fd);
     };

     return (
       <div
         onDragOver={(e) => e.preventDefault()} // 必须 preventDefault，否则 drop 不触发
         onDrop={(e) => {
           e.preventDefault();
           upload(e.dataTransfer.files[0]);
         }}
         style={{ border: "2px dashed #ccc", padding: 48, textAlign: "center" }}
       >
         {progress > 0 && progress < 100 ? (
           <div>上传中 {progress}%</div>
         ) : (
           <div>
             拖拽 .md 文件到此处，或{" "}
             <input type="file" accept=".md,.markdown" onChange={(e) => upload(e.target.files![0])} />
           </div>
         )}
         {result?.duplicate && <p style={{ color: "orange" }}>该文档已存在，未重复入库</p>}
         {result && !result.duplicate && <p>已上传，documentId: {result.documentId}</p>}
       </div>
     );
   }
   ```
   **注意**：进度条 100% 只代表上传完成，处理进度看下面的状态列表（两段进度分开呈现）。
4. **文档列表 + 状态徽章 + 轮询**（`apps/web/src/pages/Documents.tsx`）：
   ```typescript
   function Documents() {
     const [docs, setDocs] = useState<Doc[]>([]);

     useEffect(() => {
       const hasActive = (list: Doc[]) =>
         list.some((d) => d.status === "PENDING" || d.status === "PROCESSING");
       let timer: ReturnType<typeof setInterval> | undefined;

       const fetchDocs = async () => {
         const res = await fetch(`/api/documents?spaceId=${currentSpaceId}`, {
           headers: { Authorization: `Bearer ${token}` },
         });
         const list = await res.json();
         setDocs(list);
         if (hasActive(list)) {
           timer ??= setInterval(fetchDocs, 2000); // 有活跃任务才轮询
         } else if (timer) {
           clearInterval(timer);
           timer = undefined; // 全终态就停，别空转
         }
       };
       fetchDocs();
       return () => clearInterval(timer); // 卸载清理，防泄漏
     }, [currentSpaceId]);

     return (
       <table>
         <thead>
           <tr><th>标题</th><th>状态</th><th>失败原因</th><th>上传时间</th></tr>
         </thead>
         <tbody>
           {docs.map((d) => (
             <tr key={d.id}>
               <td>{d.title}</td>
               <td><StatusBadge status={d.status} /></td>
               <td title={d.errorMessage ?? ""}>{d.errorMessage ?? "-"}</td>
               <td>{new Date(d.createdAt).toLocaleString()}</td>
             </tr>
           ))}
         </tbody>
       </table>
     );
   }

   function StatusBadge({ status }: { status: string }) {
     const map: Record<string, [string, string]> = {
       PENDING: ["#999", "排队中"],
       PROCESSING: ["#1e88e5", "处理中"],
       INDEXED: ["#2e7d32", "已入库"],
       FAILED: ["#c62828", "失败"],
     };
     const [color, label] = map[status] ?? ["#999", status];
     return <span style={{ color }}>{label}</span>;
   }
   ```
   教学点：轮询只在有活跃任务时进行、终态即停、卸载即清——三个习惯一次养成（11.2 的三个坑的解法）。
5. **M2 端到端验收**（对着 README 的验收清单逐条演示）：
   - [ ] 浏览器拖拽上传一篇 `docs/learning/` 笔记 → 进度条 → PENDING → PROCESSING → INDEXED
   - [ ] 列表状态徽章流转；故意传个 .txt 看 FAILED + 失败原因展示
   - [ ] 重复上传同一文件 → "已存在"提示，`psql` 里 chunks 行数不变
   - [ ] `pnpm tsx scripts/search.ts` 最近邻查询返回合理结果
   - [ ] `Chunk` 表：headingPath / position / tokenCount / 1024 维 embedding 齐全
   - [ ] 上传 ≥2 篇 `docs/learning/` 笔记（平台自举闭环：学习笔记 = 平台语料）
6. **收尾**：录屏 `docs/retro/m2-demo.mp4`；复盘 `docs/retro/m2.md`（复盘问题见下）；更新 PLAN.md（M2 勾选完成）；`git` 分步提交。

### 验收
- 浏览器端完整流程演示通过（上传 → 进度 → 状态 → 徽章 → 失败原因 → 重复提示）
- README 的 M2 验收清单全部打勾
- 录屏 + 复盘文件在 `docs/retro/`

### 常见坑
1. **FormData 字段名不一致**：前端 `fd.append("file", ...)` 与后端 `FileInterceptor("file")` 必须同名
2. **进度 100% 就当完成了**：必须等状态到 INDEXED——两段进度分开呈现
3. **轮询泄漏**：忘了 cleanup 或无限轮询——按"有活跃才轮询、终态即停"写
4. **拖拽没 preventDefault**：文件拖进窗口页面直接跳走
5. **竞态**：上传后立刻拉列表，可能拉到 PROCESSING 前的旧状态——上传完成先等 500ms，或直接信任轮询下一轮
6. **重复上传提示不友好**：`duplicate: true` 要转成用户能看懂的话（"该文档已存在"），别把原始 JSON 甩给用户

---

## 产出物清单（本周）

- [ ] `docs/learning/idempotency-polling.md`
- [ ] 后端：checksum 查重 + `PUT /documents/:id` 整篇重建
- [ ] 前端：上传页（拖拽 + XHR 进度）、文档列表（状态徽章 + 失败原因 + 轮询）
- [ ] M2 验收清单全部通过（README 打勾）
- [ ] `docs/retro/m2-demo.mp4` + `docs/retro/m2.md`
- [ ] PLAN.md 更新（M2 完成）

## 复盘问题（周日晚写进 docs/retro/m2.md）

1. checksum 查重的边界是什么？（相同内容不同排版会被识别吗？为什么会这样？）
2. "上传进度 100%" 和 "INDEXED" 是两回事——前端是怎么把两段进度呈现给用户的？
3. 轮询 2s 的取舍是什么？什么场景该换 SSE？（M4 会学，先留个答案）
4. M2 整体复盘（概念最密的一段，逐条自检）：
   - 分片：为什么 500-800 token？重叠解决什么？语义断裂是什么？
   - 向量：余弦相似度公式？为什么语义相近方向相近？为什么"检索与生成是两类模型"？
   - 索引：HNSW 为什么快？m / ef_construction / ef_search 各管什么？
   - 哪几个概念现在还能讲清楚？哪个还不牢？写进复盘，M3 开工前补
