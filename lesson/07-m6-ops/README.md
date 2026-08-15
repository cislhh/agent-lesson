# M6 上线加固（第 22-26 周）—— 从"能跑"到"能交付、能迭代"

> 对应 PLAN.md §4 里程碑 M6、§4b 课程第 3 章（人工评估落地）+ 第 4 章（日志/备份/上线）+ 阶段五（LLMOps 最小集）+ 阶段六（安全最小集）。
> 前情：M0-M5 已完成——线上已能注册→上传→问答→引用→权限（v1.0-beta，M5 小圈子内测中）。

## 本阶段目标

做完 M6，你将得到：

1. **生产级 docker-compose**：`restart: unless-stopped` + healthcheck + 资源限制 + 非 root 运行
2. **定时备份 + 一次真实恢复演练**（"没演练过的备份 = 没有备份"）
3. **JSON 结构化日志** + 轮转 + 敏感信息脱敏
4. **监控最小集**：htop / docker stats / 磁盘告警脚本（不做全链路监控，理由见 PLAN §3）
5. **人工评估体系**：20 题评估集（事实/综合/拒答三类）+ bad case 表 + **至少一轮 bad case 迭代**
6. **安全最小集**：提示注入防御 / helmet / CORS 白名单 / 限流 / 邀请码过期
7. **发布 checklist 文档** + **v1.0 正式发布**（完整演示录屏 + 里程碑复盘）

你将学会（每个都能讲清楚）：Docker Compose 生产化五件套、nginx 容器化取舍、.env 配置管理、pg_dump 备份与恢复演练、JSON 结构化日志与日志脱敏、监控最小集、人工评估集设计与 bad case 迭代、提示注入防御、Web 安全最小集、证书续期验证、发布 checklist。

> 一句话总结本阶段价值：**M0-M5 证明了"功能能跑"，M6 证明"坏了能救、改了能验证、上线能安心"。** 这三件事正是面试和交付里最常被问深的部分（PLAN §1 决策 15：M6 概念最密，特批 4→5 周）。

## 时长与预算

5 周 × 13.5h ≈ **68h**。工作日隔天 3h 做概念任务（每周末尾标注），周末 6h 做整块开发。

**两块不可拆散的整块时间**：
- **第 24 周末**：备份脚本 + 恢复演练（恢复演练至少预留 2h，别和别的任务挤）
- **第 26 周末**：基线评估 → bad case 迭代 → v1.0 发布（评估迭代是学习价值最高的部分，优先做完；发布是机械操作可顺延）

## 验收标准（M6 结束必须能演示）

- [ ] 线上 `docker ps` 显示 db/api 均 `healthy`；`docker kill kb-api` 后自动拉起（restart 生效）
- [ ] `.env.example` 已提交 git，`.env` 在 `.gitignore` 中（`git check-ignore .env` 返回路径）
- [ ] 定时备份运行中：`crontab -l` 有备份任务；`/backup/` 下有今日备份文件；已同步一份到本地电脑
- [ ] **恢复演练记录**：`docs/retro/backup-drill-<日期>.md` 存在，本地恢复库行数与生产一致
- [ ] 日志：`docker logs kb-api` 输出 JSON 结构日志；无密码/token/完整对话内容（抽查验证）
- [ ] 监控：`htop`/`docker stats` 会用；磁盘告警脚本已挂 cron
- [ ] 评估集 20 题跑完，`docs/retro/eval.md` 有基线分数 + **至少一轮迭代的对比分数**
- [ ] 安全最小集全部落地并验证（429 限流、安全响应头、CORS 白名单、注入测试文档通过、过期邀请码被拒）
- [ ] `certbot renew --dry-run` 通过、`certbot.timer` 为 active
- [ ] `docs/design/deploy.md` 发布 checklist 完成并执行
- [ ] **v1.0 正式发布** + 完整演示录屏 `docs/retro/m6-v10-demo.mp4`（注册→上传→问答→引用→权限）+ 里程碑复盘 `docs/retro/m6.md`

## 学习点清单（概念任务，验收 = 能讲清楚）

| 概念 | 验收问题 |
|------|----------|
| Docker Compose 生产化 | `restart: unless-stopped` 和 `always` 的区别？为什么 `docker stop` 后它不会重启？healthcheck 为什么写在 compose 里而不是代码里？`depends_on: condition: service_healthy` 解决什么问题（替代什么 hack）？为什么容器要非 root 运行？`deploy.resources.limits` 在 `docker compose`（v2）里生效吗？ |
| nginx 容器化取舍 | 当前"宿主机 nginx + certbot"的 3 个优势？什么信号出现时才值得容器化？你的结论写在哪份文档？ |
| 配置管理 | `.env` 为什么不进 git？`.env.example` 的价值？compose 里 `${VAR}` 怎么替换？误提交过 `.env` 该怎么做而不是删文件了事？ |
| 备份与恢复 | pg_dump 为什么能在运行中的库上做一致性备份？纯 SQL 和 `-Fc` 自定义格式各自的恢复命令？3-2-1 原则是什么？为什么"没演练过的备份 = 没有备份"？恢复演练的完整步骤？ |
| 结构化日志 | JSON 日志比文本日志好在哪？pino 的 `redact` 是干嘛的？为什么不能记密码/token/完整对话？docker json-file 日志轮转怎么配？logrotate 什么时候才有必要？ |
| 监控最小集 | `htop` 和 `docker stats` 各看什么指标？磁盘告警脚本怎么防止误报？为什么 v1.0 只做这些、不做全链路监控（PLAN §3）？ |
| 人工评估 | 评估集三类问题各测 RAG 的哪个环节？引用准确率/忠实度/实用性怎么打分？拒答题答了算多严重？bad case 表记哪些字段？迭代时一次改几个变量、为什么？ |
| 安全最小集 | 为什么文档内容要当成"不可信数据"？提示注入测试怎么构造？helmet 设置了哪些响应头？限流参数怎么定才不误伤正常用户（含 trust proxy 坑）？邀请码过期怎么实现与迁移？ |
| 证书与发布 | `certbot renew --dry-run` 验证的是什么？`certbot.timer` 是干嘛的、怎么确认？发布 checklist 为什么要有回滚预案？ |

## 每周概览

| 周 | 主题 | 主要产出 | 文档 |
|----|------|----------|------|
| 22 | 部署生产化 | compose 加固（restart/healthcheck/资源限制/非 root）、.env.example、nginx 容器化取舍结论、CI 加分 | week-22.md |
| 23 | 安全最小集 | 提示注入防御、helmet、CORS 白名单、限流、输入长度、邀请码过期 + 验证记录 | week-23.md |
| 24 | 备份与恢复 | kb-backup.sh + crontab + 本地同步 + **第一次完整恢复演练** | week-24.md |
| 25 | 日志 + 监控 + 评估设计 | pino 结构化日志 + 轮转、磁盘告警脚本、评估集 20 题定稿 | week-25.md |
| 26 | 评估迭代 + 发布 | 基线评估、一轮 bad case 迭代、证书验证、发布 checklist、**v1.0 发布 + 演示 + 复盘** | week-26.md |

## 产出物清单

- `docs/learning/compose-prod.md`、`nginx-containerization.md`、`env-management.md`（W22）
- `docs/learning/prompt-injection.md`、`web-security-min.md`（W23）
- `docs/learning/backup-restore.md`、`structured-logging.md`（W24/W25）
- `docs/learning/monitoring-min.md`、`eval-basics.md`（W25/W26）
- `docs/design/deploy.md`（W22 建骨架：nginx 取舍决策 → W26 补发布 checklist）
- `docs/design/eval-set.md`（评估集 20 题，常驻）
- `docs/retro/eval.md`（评估记录 + bad case 表 + 迭代对比）
- `docs/retro/backup-drill-<日期>.md`、`docs/retro/w22.md`~`w26.md`、`docs/retro/m6.md`
- `docs/retro/m6-v10-demo.mp4`
- 代码：docker-compose.yml 加固、kb-backup.sh、disk-warn.sh、安全与日志改动
- `.env.example`（提交）+ `.env`（VPS 上，不提交）

## 常见总坑（先看再开工）

1. **crontab 环境变量**：cron 的 PATH 极简（默认 `/usr/bin:/bin`），`docker` 命令找不到或行为诡异 → 脚本里写 docker 全路径（`command -v docker` 查一次写死），脚本先手动跑通再挂 cron
2. **pg_dump 版本不一致**：用 `docker exec kb-db pg_dump`（版本自动与容器内 Postgres 一致）；别在宿主机装 Postgres 客户端直接 dump（版本 < 服务器会报错或悄悄失败）
3. **恢复演练必须真的做**：首次演练大概率在"备份文件损坏/漏表/命令写错"上翻车——这正是要做它的原因；演练要在**本地**做，别拿生产库做实验
4. **评估集问题质量决定迭代方向**：问题必须贴近真实用户提问（从平台真实会话里收集），编造的"完美问题"会让迭代方向失真
5. **限流误伤正常用户**：参数按"正常用户频率 × 3 余量"定；登录严、问答宽；别忘了 nginx 反代下的 `trust proxy`（否则所有请求同一个 IP，误伤所有人）
6. **CORS 白名单改完不验证**：改成白名单后前端直接跨域失败 → 用 `curl -H "Origin: https://你的前端域名" -I` 验证 200/403
7. **`restart: unless-stopped` 语义**：异常退出会自动拉起，但 `docker stop`（手动停止）不会；`docker compose down` 会停但**不会删数据卷**（`-v` 才会，永远别加）
8. **日志记敏感信息**：密码/token/完整对话一旦进日志，等于明文落盘 → pino `redact` + 记录字段取舍（见 W25）
9. **非 root 容器对卷无写权限**：API 若要写文件（上传临时目录），`USER node` 后要调整目录属主或用只读挂载
10. **healthcheck 的 compose 版本坑**：`condition: service_healthy` 需要 compose v2；`deploy.resources.limits` 同理（v1 只在 swarm 生效）
11. **证书坑**：`certbot.timer` 可能未启用（`systemctl enable --now certbot.timer`）；`renew --dry-run` 失败先查域名解析和 nginx 配置
12. **`.env` 误提交 git**：删文件不够——密钥已泄露，必须轮换（改密码/重新生成 JWT_SECRET），再补 .gitignore
13. **磁盘告警误报**：`df` 解析的列在不同主机可能不同；阈值别设太死（85% 起步），awk 解析先手动跑一次确认输出
14. **评估是"每次改动跑一遍"**：改完检索/分片/提示词忘了重跑评估 = 不知道改坏了什么；改参数要顺手更新 `docs/design/` 里的记录
