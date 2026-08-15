# M6 第 24 周：备份与恢复 —— 定时备份 + 第一次真实恢复演练（第 24 周）

> 本周是本阶段**最重的一周**：备份是"做了没人夸、没做要命"的事；恢复演练是 M6 验收硬项。周末 6h 的两块时间（备份脚本 / 恢复演练）都别拆散。

## 本周目标与验收

- [ ] 目标：定时备份上线（crontab + 保留最近 7 份 + 同步一份到本地）；**完成第一次完整恢复演练**并记录
- [ ] 验收 1：`crontab -l` 能看到备份任务；`/backup/` 下有刚生成的备份文件；本地电脑 `~/kb-backup/` 有同步副本
- [ ] 验收 2：**恢复演练**：在本地 Docker 里恢复最新备份，关键表行数与生产一致（差异为 0），记录在 `docs/retro/backup-drill-<日期>.md`
- [ ] 验收 3：能讲清楚："没演练过的备份 = 没有备份" 为什么成立；3-2-1 原则；恢复的完整步骤
- [ ] 验收 4：能讲清 pg_dump 为什么能在运行中的库上安全备份；为什么必须用 `docker exec` 调容器内的 pg_dump

**任务安排**：工作日隔天 3h → 任务 24.1、24.2；周末 6h → 任务 24.3（备份脚本 1.5h + 恢复演练 2.5h + 收尾验证 1h + 缓冲 1h）。

---

## 任务 24.1 pg_dump 与备份策略（工作日约 1.5 天）

### 为什么
你的全部价值都在数据库里：用户、文档分片、向量、会话。VPS 硬盘会坏、手滑会 `DROP`、勒索软件会来。备份是"数据没了也能回来"的唯一手段。本周学的不是"敲一条命令"，而是一套**策略**。

### 官方链接（看哪部分）
- pg_dump 文档（重点看格式选项 -F）：https://www.postgresql.org/docs/16/app-pgdump.html
- pg_restore：https://www.postgresql.org/docs/16/app-pgrestore.html
- 3-2-1 备份原则（维基百科，英文）：https://en.wikipedia.org/wiki/Backup#3-2-1_rule

### 怎么学
1. **pg_dump 为什么能在线备份**：Postgres 用 MVCC 快照隔离——`pg_dump` 启动时建立一个一致性快照，之后其他连接的写入不会影响它读到的数据。所以**不用停库**，备份可以在生产运行中执行。
2. **两种输出格式的取舍**：
   - **纯 SQL**（`pg_dump -U kb -d kb > kb.sql`，默认格式）：文本可读、可 grep、恢复用 `psql -f`。适合小库、适合人类排障。
   - **自定义格式 -Fc**（`pg_dump -Fc -f kb.dump`）：二进制压缩、体积小、`pg_restore` 支持选择性恢复与并行恢复。适合大库、专业备份。
   - M6 先用纯 SQL（贴合"能看懂、能排障"的学习目标）；知道 -Fc 的存在和它的恢复命令（`pg_restore -d kb kb.dump`）即可。
3. **3-2-1 原则**：**3 份副本**（生产库 + VPS 本地 /backup + 本地电脑/对象存储）、**2 种介质**（VPS 磁盘 + 你家的硬盘 或 对象存储）、**1 份异地**（不在 VPS 这台机器上）。VPS 上的 /backup 和数据库同一台机器，**不算异地**——机器整体挂掉时它一起没。
4. **保留策略**：保留最近 7 份（每天一份 = 一周回退窗口）。过期即删，防止备份把磁盘吃满（备份本身成为事故源）。
5. **同步方式二选一（本周都要做）**：
   - **rsync 到本地电脑**（推荐，零成本）：Mac 上 `rsync -avz root@<VPS>:/backup/ ~/kb-backup/`，每周手动或加本地 cron
   - **对象存储**（可选加分）：`rclone sync /backup remote:kb-backup`（rclone 支持 Cloudflare R2 / 阿里云 OSS，免费额度够用）
6. **版本一致性坑（必须讲清）**：pg_dump 客户端版本必须 ≥ 服务器版本。服务器是 PG16 → 宿主机上随便装的 pg_dump（可能 PG14/15）会报 `server version mismatch` 或悄悄失败。**用 `docker exec kb-db pg_dump` 最稳**——容器内就是与数据库完全相同的版本。这也是为什么本周所有命令都从容器内跑。
7. 写笔记 `docs/learning/backup-restore.md`：在线备份原理、格式取舍、3-2-1、保留策略、版本一致性。

### 怎么做（项目内）
本周只读概念 + 笔记，脚本在周末写。先确认两件事：
```bash
ssh root@<VPS>
df -h            # 确认根分区剩余空间足够放备份（轻量 VPS 默认 40-60G，备份几 MB-几十 MB，没问题）
docker ps --filter name=kb-db   # 确认容器名确实是 kb-db（脚本要写死它）
```

### 验收
- `docs/learning/backup-restore.md` 完成
- 能对着空讲：在线备份原理 / 3-2-1 / 为什么 docker exec

### 常见坑
- **宿主机直接 `pg_dump -h localhost`** → 版本不匹配或权限问题；一律 `docker exec kb-db pg_dump`
- **备份和数据库同机不同目录就以为"异地"了** → 机器挂了一起没；异地必须离开这台 VPS
- **备份文件权限** → `/backup` 里的 .sql 含全部数据（含用户邮箱），`chmod 600` 或放 root 专属目录

---

## 任务 24.2 为什么"没演练过的备份 = 没有备份" + 恢复演练设计（工作日约 1 天）

### 为什么
备份流程里有无数种"看似成功、实际不可用"的失败模式：备份文件损坏、漏了某个 schema、pg_dump 版本不对静默降级、恢复命令记错、恢复后发现密码不对连不上……**只有真的把备份恢复到一台空机器上并验证数据，你才知道备份到底能不能用。** 这也是面试官最爱问的运维题："你们的备份验证过吗？"

### 怎么学
1. 接受一个事实：**首次演练大概率会翻车**——这正是演练的意义。翻车点通常在：备份命令没产出文件（静默失败）、恢复时 `psql` 报权限/编码错误、恢复成功但行数对不上（漏表）。
2. 演练设计原则：
   - **在本地做，不在生产做**：本地 Docker 起一个空 Postgres（与生产同版本 pg16），恢复进去，验证——生产零风险
   - **验证要"数据级"**：不只是"能启动"，要对比行数、抽查关键记录
   - **演练要可重复**：步骤写进文档，以后每次改备份方案都重跑一遍
3. **恢复演练清单**（周末照此执行）：
   1. 本地拉取最新备份文件（scp 或 rsync 下来的 ~/kb-backup/ 里最新的 .sql）
   2. 本地起空库（与生产**同版本**：pgvector/pgvector:pg16，**换端口 5433** 避免和本地开发库冲突）
   3. 建库（备份若不含 CREATE DATABASE 需手动建）
   4. 用 `psql` 恢复备份文件
   5. **验证**：`\dt` 看表、关键表行数对比生产（documents/chunks/users/…）、抽查一条向量数据（`SELECT count(*) FROM chunks`）
   6. （进阶，可选）本地起 API 指向恢复库，跑一次问答——验证"恢复的库 + 应用"整体可用
   7. 写演练记录 `docs/retro/backup-drill-<日期>.md`：备份文件、恢复命令、行数对比表、发现的问题、下次改进
4. **演练频率**：M6 至少 1 次；以后**每次改备份方案**重跑；季度性抽查（v1.1 起可脚本化）。

### 验收
- `docs/learning/backup-restore.md` 补上演练设计小节
- 能讲清：为什么必须演练、演练在哪做、验证到什么程度才算"恢复成功"

---

## 任务 24.3（周末 6h）备份脚本 + crontab + 本地同步 + 第一次完整恢复演练

### 为什么
把 24.1/24.2 的概念变成 VPS 上真正在跑的定时任务，并在本地完成第一次演练——"生产有备份 + 备份被验证过"两个验收一起达成。

### 怎么做（命令级）

**第一步：备份脚本（VPS 上）**

新建 `/usr/local/bin/kb-backup.sh`：
```bash
#!/usr/bin/env bash
# KB 知识库定时备份脚本
set -euo pipefail

BACKUP_DIR=/backup
KEEP=7                       # 保留最近 7 份
STAMP=$(date +%Y%m%d_%H%M%S)
DB_USER=kb                   # 与 .env 的 POSTGRES_USER 一致
DB_NAME=kb                   # 与 .env 的 POSTGRES_DB 一致
CONTAINER=kb-db

mkdir -p "$BACKUP_DIR"
# 用容器内的 pg_dump（版本与服务器一致）；重定向在宿主机执行，文件落在宿主机
docker exec "$CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" > "$BACKUP_DIR/kb_${STAMP}.sql"
echo "backup ok: $BACKUP_DIR/kb_${STAMP}.sql"

# 只保留最近 KEEP 份
ls -t "$BACKUP_DIR"/kb_*.sql | tail -n +$((KEEP + 1)) | xargs -r rm -f
```
```bash
chmod +x /usr/local/bin/kb-backup.sh
/usr/local/bin/kb-backup.sh     # 手动跑一次，确认产出文件
ls -l /backup/                  # 应看到 kb_YYYYMMDD_HHMMSS.sql
```

**第二步：挂 cron（root 的 crontab）**
```bash
crontab -e
```
加入（`30 2 * * *` = 每天凌晨 2:30，避开高峰）：
```
30 2 * * * /usr/local/bin/kb-backup.sh >> /var/log/kb-backup.log 2>&1
```
```bash
crontab -l            # 确认已写入
# 等不了明天？手动触发验证脚本本身没问题即可；也可以把时间临时改成分钟级测一次再改回来
```
> **cron 环境变量坑**：cron 的 PATH 极简（默认 `/usr/bin:/bin`），`docker` 通常能命中，但**其他命令（如 rsync/rclone）不一定**。脚本内统一用 `#!/usr/bin/env bash` + 全路径，或开头 `export PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"`。**先手动跑通再挂 cron**——cron 不会告诉你脚本哪行挂了，只会静默失败（或写进日志）。

**第三步：同步一份到本地（异地副本）**
本地电脑（Mac）执行：
```bash
mkdir -p ~/kb-backup
rsync -avz root@<VPS_IP>:/backup/ ~/kb-backup/
ls -l ~/kb-backup/    # 看到备份文件
```
每周手动一次即可；想自动化就在 Mac 上挂 `launchd` 或 `cron`（Mac 自带 cron，`crontab -e` 同样可用）。
（可选加分：`rclone config` 配 Cloudflare R2 / 阿里云 OSS，`rclone sync /backup remote:kb-backup`，实现对象存储异地副本。）

**第四步：第一次完整恢复演练（重点，预留 2.5h）**

按 24.2 清单执行，命令级：

```bash
# 1. 本地已有最新备份（上一步 rsync 下来的）
LATEST=$(ls -t ~/kb-backup/kb_*.sql | head -1)
echo "$LATEST"

# 2. 本地起空库（注意端口 5433，避免撞本地开发库 5432；同版本 pg16）
docker run -d --name kb-restore \
  -e POSTGRES_USER=kb -e POSTGRES_PASSWORD=kb123456 -e POSTGRES_DB=kb \
  -p 5433:5432 \
  pgvector/pgvector:pg16
# 等待就绪
docker exec kb-restore pg_isready -U kb -d kb

# 3. 建库（备份文件是纯 SQL 且不含 CREATE DATABASE 时；pgvector 扩展已在镜像里）
docker exec kb-restore createdb -U kb kb_restore

# 4. 恢复
docker exec -i kb-restore psql -U kb -d kb_restore < "$LATEST"

# 5. 验证——行数对比（生产 vs 恢复）
# 生产（VPS）：
docker exec kb-db psql -U kb -d kb -c 'SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM documents) AS docs, (SELECT count(*) FROM chunks) AS chunks, (SELECT count(*) FROM spaces) AS spaces;'
# 恢复（本地）：
docker exec kb-restore psql -U kb -d kb_restore -c 'SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM documents) AS docs, (SELECT count(*) FROM chunks) AS chunks, (SELECT count(*) FROM spaces) AS spaces;'
# 四张表数字一致 = 恢复成功。抽查：SELECT email FROM users LIMIT 3; 确认内容对得上
```

**验证到什么程度算成功**：四张表行数一致 + 抽查内容一致 + `\dt` 无缺表。如果行数不一致：查 `psql` 恢复日志里的报错（缺扩展？编码？权限？），记进演练记录。

**第五步：写演练记录** `docs/retro/backup-drill-<日期>.md`：
```markdown
# 恢复演练记录 2026-XX-XX
- 备份文件：kb_2026XXXX_HHMMSS.sql（日期、大小）
- 恢复环境：本地 Docker pgvector/pgvector:pg16，端口 5433
- 恢复命令：…（贴上面第 4 步）
- 验证结果：四表行数对比表（生产 vs 恢复）+ 抽查记录
- 发现的问题：无 / …（如实记录，这正是演练的价值）
- 下次改进：…
```

**收尾**：演练结束后清理本地演练容器（`docker rm -f kb-restore`）——但**保留 ~/kb-backup 的备份文件**（它是你的异地副本）。

### 验收
- `crontab -l` 有备份任务；`/backup/` 有文件；`~/kb-backup/` 有同步副本
- 演练记录文档完成，四表行数一致
- 能完整讲一遍：备份 → 同步 → 恢复 → 验证 的链路和每一步的理由

### 常见坑
- **`docker exec -i` 忘了 `-i`** → stdin 不转发，`< 文件` 静默读不进去，恢复结果为空库——演练时最容易栽在这
- **恢复库端口撞 5432** → 本地开发库被覆盖（数据灾难）；一律用 5433
- **`createdb` 报扩展不存在** → 备份里带了 `CREATE EXTENSION vector` 而恢复库镜像没装 pgvector → 用 pgvector 镜像（自带）而不是裸 postgres 镜像
- **行数对不上就跳过** → 不行，这就是演练的核心产出；查日志修到一致为止
- **crontab 写错路径** → 脚本在 `/usr/local/bin` 而 cron 里写相对路径 → 用全路径；`crontab -l` 复查
- **演练用旧备份文件** → 演练必须用"最新"备份，否则验证的是历史版本；`ls -t | head -1` 取最新

---

## 产出物清单（本周）

- [ ] `docs/learning/backup-restore.md`（含演练设计）
- [ ] `/usr/local/bin/kb-backup.sh`（VPS）+ crontab 任务 + `/var/log/kb-backup.log`
- [ ] `/backup/` 有备份文件；`~/kb-backup/` 有本地副本（+ 可选 rclone 对象存储）
- [ ] `docs/retro/backup-drill-<日期>.md`（行数对比表 + 问题记录）
- [ ] 复盘 `docs/retro/w24.md`

## 复盘问题（周日晚写进 docs/retro/w24.md）

1. 演练中翻车了吗？翻在哪一步？如果没翻车，想想还有什么场景没覆盖（比如数据库密码被改、容器名变了）？
2. 讲给自己听：从"点一下备份"到"数据真的能回来"，中间有几个环节？每个环节可能怎么挂？
3. 现在的备份策略，最坏情况下会丢多少数据（RPO）？多久能恢复（RTO）？这个数字你满意吗？
4. 下周做日志和监控——想想：线上出问题时，你希望日志里有什么信息？
