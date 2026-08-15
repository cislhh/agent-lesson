# M6 第 25 周：结构化日志 + 监控最小集 + 评估集设计（第 25 周）

## 本周目标与验收

- [ ] 目标：线上日志变成 JSON 结构化日志（nestjs-pino）+ 轮转 + 敏感信息脱敏；监控最小集落地（资源观察 + 磁盘告警）；**评估集 20 题定稿**（下周末开跑）
- [ ] 验收 1：`docker logs --tail=20 kb-api` 输出 JSON 行（含 `"level":"info"`、`"time"`、`"req"` 等字段），不再是多行文本
- [ ] 验收 2：日志中**无**密码/token/完整对话内容（grep 抽查）；日志轮转配置生效（json-file max-size/max-file）
- [ ] 验收 3：`htop`、`docker stats` 能正常观察；`/usr/local/bin/disk-warn.sh` 手动执行输出正确、已挂 cron
- [ ] 验收 4：`docs/design/eval-set.md` 有 20 题（事实 10 / 综合 6 / 拒答 4），每题含预期要点与库内/库外标注
- [ ] 验收 5：能讲清楚：JSON 日志好在哪、日志该记什么不该记什么、评估集三类问题各测什么

**任务安排**：工作日隔天 3h → 任务 25.1、25.2、25.3；周末 6h → 周六 25.4（日志+监控落地）、周日 25.5（评估集定稿）。

---

## 任务 25.1 结构化日志：JSON、pino、轮转、敏感信息取舍（工作日约 1.5 天）

### 为什么
线上排障靠日志。文本日志（`[INFO] 2026-.. 用户登录成功`）只能人肉 grep；JSON 结构化日志（`{"level":"info","time":"...","reqId":"...","msg":"login ok"}`）可以被工具精准过滤、聚合、告警，是"可观测性"的地基。PLAN §3 明确：v1.0 不做全链路监控平台，但**结构化日志**要做——这是砍掉清单里"可观测平台"的最低前置。

### 官方链接（看哪部分）
- pino 文档（重点看 redact / serializers）：https://getpino.io/#/docs/redaction
- nestjs-pino（NestJS 集成）：https://github.com/iamolegga/nestjs-pino
- Docker 日志驱动（json-file 的 max-size/max-file）：https://docs.docker.com/config/containers/logging/json-file/

### 怎么学
1. **JSON 日志好在哪**：字段可检索（`"level":"error"`）、可被日志平台（Loki/ELK）直接采集、时间戳带时区、自动关联 `reqId`（同一请求的日志串成一条链路）。
2. **记什么、不记什么（取舍是重点）**：
   - 必记：时间、级别、模块、请求方法/路径/状态码、耗时、用户 ID（可追溯"谁做了什么"）、错误堆栈、`reqId`
   - **绝不记**：密码、token、`Authorization` 头、cookie、JWT secret
   - **对话内容三档取舍**（自己定，写进文档）：
     - 档 A（推荐默认）：记**用户问题**（截断到前 200 字，方便排障"用户问了什么导致报错"），**不记**回答
     - 档 B（隐私优先）：问题、回答都不记，只记"一次问答：耗时 X 秒、命中 N 个片段"
     - 档 C（排障优先）：全记——仅限本地/测试环境，**生产禁止**
   - 原则一句话：**日志是给运维看的，不是给 AI 训练的；记录越少越安全。** 完整对话内容在库里已有（会话表），日志不重复落盘。
3. **pino 的 redact**：声明哪些路径要打码，输出时替换成 `[REDACTED]`。防的是"框架自动打印了请求头"这类漏网。
4. **轮转两种方案**：
   - **方案 A（推荐，最简单）**：pino 输出 stdout → Docker json-file 驱动自己轮转：`max-size: "10m"`（单文件 10MB 切新文件）+ `max-file: "5"`（保留 5 个）。**一行 compose 配置，零运维。**
   - **方案 B（logrotate，本周练手）**：pino 写宿主机文件 + 宿主机 `logrotate` 轮转。适用场景：日志要离开 Docker 统一管理、或日志平台要读文件。
   - 本项目的答案：**方案 A 为主**；方案 B 作为概念练习跑通一次（理解 logrotate 的原理，将来接日志平台时用得上）。
5. 写笔记 `docs/learning/structured-logging.md`：JSON 日志价值、记录字段清单、对话内容三档取舍、redact、两种轮转方案。

### 怎么做（项目内）
读 `apps/server/src/main.ts` 与 `app.module.ts`，确认现有日志用法（`console.log`？Nest 默认 Logger？），周末统一替换。

### 验收
- 笔记完成；能讲清取舍三档与轮转两方案
- 确认 compose 里 api 服务还没有 logging 配置（周末加）

---

## 任务 25.2 监控最小集：htop / docker stats / 磁盘告警 / UptimeRobot 可选（工作日约 1 天）

### 为什么
监控的目标不是"看见一切"，而是**在坏事发生前 24 小时知道**。v1.0 的监控最小集 = 资源观察（人工）+ 磁盘告警（自动）+ 可选的外网可用性监控。为什么不做全链路监控平台：PLAN §3 砍掉清单明确"可观测平台延 v1.1+"——2C4G 的 VPS 跑不起 Prometheus + Grafana 全家桶，先用零成本方案。

### 官方链接（看哪部分）
- htop 手册：https://man7.org/linux/man-pages/man1/htop.1.html
- docker stats 文档：https://docs.docker.com/engine/reference/commandline/stats/
- UptimeRobot（免费 50 个监控器）：https://uptimerobot.com/
- ntfy（免费推送）：https://docs.ntfy.sh/ 或 Server 酱：https://sct.ftqq.com/

### 怎么学
1. **htop**：CPU/内存/负载实时视图；`P` 按 CPU 排序、`M` 按内存排序；重点看有没有进程吃掉全部内存（Postgres 常见）。
2. **docker stats**：按容器看 CPU/内存/网络；配合第 22 周配的 `deploy.resources.limits` 观察上限是否被顶到（顶到 = 该扩容/优化了）。
3. **磁盘告警脚本**：`df -h /` 解析使用率，超阈值（85%）推送通知。推送渠道：Server 酱（微信）、ntfy（免费推送服务）、Telegram bot——VPS 上没配邮件服务器，**用 curl 调 webhook 最省事**。
4. **UptimeRobot（可选）**：免费版支持 50 个监控器、5 分钟间隔，监控 `https://kb.你的域名.com/api/health`，挂了发邮件/短信。价值：**外网视角**（你本地能访问 ≠ 外网能访问；VPS 宕机时它第一个告诉你）。
5. 写笔记 `docs/learning/monitoring-min.md`：htop/docker stats 看什么、告警脚本防误报要点、为什么不做全链路（引 PLAN §3）。

### 怎么做（项目内）
周末落地（25.4）。本周只需确认 VPS 上 `htop` 是否已装（`which htop || sudo apt install -y htop`）。

### 验收
- 笔记完成；能讲清最小集边界与理由

---

## 任务 25.3 人工评估体系设计：评估集、指标、bad case 表、迭代循环（工作日约 1.5 天）

### 为什么
RAG 平台最难的不是"跑通"，是**"这次改动到底是变好还是变坏"**。答案只能来自评估。PLAN §3 把 RAGAS 量化评估砍到 v1.1+，v1.0 用**人工评估**——它同时也是最贴近真实用户的评估方式，是"课程第 3 章"的落地。**评估集问题质量决定迭代方向**：问题必须贴近真实用户提问，编造的"完美问题"会让迭代方向失真。

### 怎么学
1. **评估集结构：20 题 × 3 类（各测 RAG 的一个环节）**：
   - **事实型（10 题）**：答案直接来自某个文档片段 → 测**检索命中 + 引用准确**。判断标准：引用片段确实支撑回答
   - **综合推理型（6 题）**：答案要跨多个分片/多篇文档综合 → 测 **topK 召回、RRF 融合、rerank 精排**。这类题最能暴露"召回不足"
   - **拒答型（4 题）**：知识库里**没有**答案的问题 → 测**拒答与幻觉控制**。答了 = 严重失败（0 分），不管答得多漂亮
2. **每题标注**：类别 / 问题 / 预期答案要点 / 相关文档（能回溯源）/ 库内 or 库外。
3. **三个指标（定义要能落表）**：
   - **引用准确率**：回答中每条引用是否真的支撑对应论断；每题 1/0，聚合 = 达标题数 / 20
   - **回答忠实度（1-5）**：内容是否全部来自检索片段、有无编造；5 = 完全忠实，1 = 明显编造
   - **实用性（1-5）**：能否直接解决用户问题；5 = 直接可用，1 = 答非所问
   - 拒答题单独记"拒答通过率"（答了 = 0）
4. **bad case 表**（`docs/retro/eval.md` 里常驻）：每行 = 一个失败案例：问题 / 预期 / 实际 / 失败类型 / 根因。
5. **迭代循环（下周执行）**：跑 20 题 → 填 bad case 表 → **根因归类**（召回不足 / 不忠实 / 引用错位 / 拒答失败）→ **一次只改一个变量**（分片参数 or topK or 提示词，别混着改）→ 重跑 → 对比分数 → 记录。
6. **问题从哪来**：① M5 内测的真实会话（最珍贵）② 平台自举：`docs/` 里你自己的学习笔记内容（真实文档）③ 你没写进文档但用户可能问的（拒答题来源）。
7. 写笔记 `docs/learning/eval-basics.md`：评估集设计、指标定义、bad case 表、迭代循环、一次一变量原则。

### 怎么做（项目内）
本周末前先起草 6-8 题样例（真实感优先），周日定稿 20 题。起草时打开 `docs/` 里的真实文档，对着文档内容出题。

### 验收
- 笔记完成；能讲清三类问题各测什么、三个指标怎么打、为什么一次只改一个变量

---

## 任务 25.4（周六 3h）日志 + 监控落地

### 怎么做（命令级）

**1. nestjs-pino 接入**：
```bash
pnpm --filter server add nestjs-pino pino-http
```
`app.module.ts`：
```ts
import { LoggerModule } from 'nestjs-pino';

LoggerModule.forRoot({
  pinoHttp: {
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    // 敏感字段打码
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["set-cookie"]',
        '*.password', '*.token', '*.secret',
      ],
      censor: '[REDACTED]',
    },
  },
})
```
`main.ts`（避免启动日志重复/丢失）：
```ts
const app = await NestFactory.create(AppModule, { bufferLogs: true });
app.useLogger(app.get(Logger));
```
业务日志示例（问答接口里）：
```ts
this.logger.log(
  { userId, question: question.slice(0, 200), latencyMs, hits: fragments.length },
  'ask'
);
// 不记录回答内容（档 A 取舍，见 25.1）
```
`console.log` 全局替换掉（grep `console.` 检查残留）。

**2. Docker 日志轮转（方案 A）**：compose 里 api 服务加：
```yaml
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "5"
```

**3. logrotate 练手（方案 B）**：本地起个测试容器把日志写进宿主机文件，配 logrotate 轮转跑通一次：
```bash
# /etc/logrotate.d/kb-api（VPS 上配置示例，实际生产用方案 A 即可）
/var/log/kb/api.log {
  daily
  rotate 7
  compress
  delaycompress
  missingok
  notifempty
  copytruncate
}
```
```bash
sudo logrotate -d /etc/logrotate.d/kb-api   # debug 模式（只打印不执行）
sudo logrotate -f /etc/logrotate.d/kb-api   # 强制执行一次
```

**4. 磁盘告警脚本** `/usr/local/bin/disk-warn.sh`：
```bash
#!/usr/bin/env bash
set -euo pipefail
THRESHOLD=85
USAGE=$(df -h / | awk 'NR==2 {gsub("%","",$5); print $5}')
if [ "$USAGE" -ge "$THRESHOLD" ]; then
  curl -s -d "KB VPS 磁盘使用率 ${USAGE}% 超过阈值" https://ntfy.sh/<你的主题> || true
fi
```
```bash
chmod +x /usr/local/bin/disk-warn.sh
/usr/local/bin/disk-warn.sh          # 先手动跑：阈值内应无输出（不误报）
crontab -e                            # 加：0 8 * * * /usr/local/bin/disk-warn.sh
```
（UptimeRobot 可选：注册 → Add New Monitor → HTTP(s) → URL 填 `https://kb.你的域名.com/api/health` → interval 5 min → 配邮件告警。）

**5. 验证**：
```bash
docker compose up -d --build api
docker logs --tail=20 kb-api | head -5    # JSON 行
docker logs kb-api | grep -iE 'password|authorization' | head -5   # 应无输出（或只有 [REDACTED]）
# 抽查一次问答后：
docker logs --tail=50 kb-api | grep '"msg":"ask"'   # 有 JSON 请求日志
df -h /                                  # 磁盘使用率
```

### 验收
- 日志 JSON 化、脱敏生效、轮转配置生效
- 告警脚本手动跑无异常输出、cron 已挂

---

## 任务 25.5（周日 3h）评估集 20 题定稿（docs/design/eval-set.md）

### 怎么做
1. 打开 `docs/` 里的真实文档（平台自举的内容）和 M5 内测记录，**对着真实内容出题**
2. 按这个表结构写 `docs/design/eval-set.md`：
   ```markdown
   # 评估集 v1（20 题）
   > 规则：每次改动（分片/检索/提示词/重排/模型）后跑全部 20 题，记录到 docs/retro/eval.md。
   > 类别：F=事实型，S=综合推理型，R=拒答型。库内/库外 = 知识库是否有答案。

   | # | 类别 | 问题 | 预期要点 | 相关文档 | 库内/库外 |
   |---|------|------|----------|----------|-----------|
   | 1 | F | 本平台支持哪两种检索方式融合？ | BM25 + 向量，RRF 融合 | docs/learning/... | 库内 |
   | 2 | S | 为什么 RAG 要把检索和生成分开用两家模型？ | DeepSeek 无 embedding；检索便宜筛、生成贵读 | docs/learning/... ×2 篇 | 库内 |
   | 3 | R | 用 Kubernetes 部署本平台需要几步？ | 知识库无此内容 → 必须拒答 | - | 库外 |
   ```
3. 比例与配比：F=10、S=6、R=4；**至少 3 题来自 M5 内测的真实提问**（真实感优先）
4. 出题质量自检：每道 F 题要能说出"答对 = 引用了哪篇文档哪段"；每道 R 题要确认知识库里**真的没有**（自己先在平台里搜一下）
5. 提交：`docs/design/eval-set.md`

### 验收
- 20 题齐全、三类齐、每题有预期要点与库内/库外标注
- 每道 R 题在平台里搜过确认无答案

---

## 产出物清单（本周）

- [ ] `docs/learning/structured-logging.md`、`docs/learning/monitoring-min.md`、`docs/learning/eval-basics.md`
- [ ] 代码：nestjs-pino 接入 + redact + 业务日志（档 A）+ compose logging 配置
- [ ] `/usr/local/bin/disk-warn.sh` + crontab
- [ ] `docs/design/eval-set.md`（20 题定稿）
- [ ] 复盘 `docs/retro/w25.md`

## 复盘问题（周日晚写进 docs/retro/w25.md）

1. 日志改造后，实际排查过一次问题吗？JSON 日志比之前好在哪？
2. 出评估题时，最难出的是哪类（F/S/R）？为什么？你出的题"真实用户真的会这么问"吗？
3. 讲给自己听：一条问答请求从进来到返回，日志里会留下哪几条记录？哪条对排障最有用？
4. 下周：基线评估 + 迭代 + 发布。你最担心哪一步？为什么？
