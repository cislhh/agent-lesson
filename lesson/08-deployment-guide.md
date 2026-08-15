# 部署手册（第 20 周使用）—— 国内 VPS + ICP 备案 + 上线

> **前置说明**：部署后置方案（PLAN 决策 9 修订，2026-08-15）。M0-M4 纯本地开发；第 20 周买国内服务器 + 发起备案，备案等待期（7-20 工作日）并行做 M5 本地打磨；备案通过后部署 v1.0-beta → 小圈子内测。
> **概念前置**：本手册是实操，概念（VPS/备案/DNS/nginx/HTTPS）在 M0 week-01 任务 1.1 和 week-03 任务 3.1 已学，忘记先回去复习。

## 0. 为什么是国内而不是香港（决策回顾）

部署后置后，"备案卡里程碑"和"GitHub/Docker 需镜像加速"两个原劣势消失；国内方案新增优势：DeepSeek/硅基流动 API 直连、国内用户访问延迟低、人民币支付/中文客服。镜像加速是国内开发者必备技能，本手册第 3 节集中学会。详见 PLAN.md §7。

---

## 1. 购买国内轻量 VPS（预计 30 分钟）

### 1.1 注册 + 实名认证（前置，必须做）
- 打开阿里云 https://www.aliyun.com 或腾讯云 https://cloud.tencent.com ，手机号注册（或支付宝/微信快捷登录）
- 账号中心完成**实名认证**：个人认证 = 身份证正反面 + 人脸识别，几分钟
- ⚠️ 不实名买不了服务器、备不了案

### 1.2 购买
- 产品页：阿里云轻量 https://www.aliyun.com/product/swas 或腾讯云轻量 https://cloud.tencent.com/product/lighthouse → 「立即购买」
- 关键选项：
  - **地域：选你所在省份或就近的国内地域**（如华东/华南，备案主体按身份证地址所在地管局审核）
  - **镜像：Ubuntu 24.04 LTS**
  - **套餐：2 核 4G**（别选 2G，Postgres + pgvector 会 OOM）
  - 带宽按默认（国内轻量通常 3-6Mbps，够用）；时长按月或按年（新用户促销常比香港便宜，可能 ¥300-500/年）
- 支付 → 进**轻量应用服务器控制台** → 记下**公网 IP**（进密码管理器）

### 1.3 初始配置
1. **重置 root 密码**（服务器详情 → 重置密码，至少 12 位混合字符；**⚠️ 重置后需重启实例生效**）
2. **防火墙放行 22、80、443**（轻量服务器「防火墙」页面添加规则）
3. SSH 登录测试：
   ```bash
   ssh root@<公网IP>
   ```

---

## 2. ICP 备案全流程（预计准备 1-2 小时，审核 7-20 工作日）

> 备案核心原则：**"服务器在中国" + "主体信息真实"**。域名在哪买的都可以备案，但必须满足本节三个条件。

### 2.1 三个前置条件（缺一不可）
1. **域名完成实名认证**：登录你的域名注册商后台（忘了在哪买的？who.is 查，或翻邮箱找注册邮件），上传身份证实名，1-3 个工作日
2. **关闭 WHOIS 隐私保护**：注册商后台关掉隐私保护——管局核查 WHOIS 与备案主体一致，隐私开着直接驳回
3. **域名持有者 = 备案主体**：个人备案，域名注册人信息必须是你自己（姓名/证件号一致）；不一致要先域名过户

### 2.2 发起备案
- 登录云厂商控制台 → 找到「ICP 备案」入口（阿里云：控制台 → ICP 备案；腾讯云：控制台 → 网站备案）
- 按向导填：主体信息（个人：身份证正反面、手机号、住址）→ 网站信息（域名、网站名称如"KB 知识库"、服务内容选"其他"）→ 上传材料 → 提交
- 云厂商初审（1-2 天）→ 短信核验 → 省通信管理局审核（最长 20 个工作日，资料准确通常 1 周内有结果）
- ⚠️ **审核期间网站不能解析访问**——所以部署动作等备案通过后再做，等待期做 M5 本地打磨

### 2.3 备案通过后
- 网站底部必须挂备案号（`<a href="https://beian.miit.gov.cn">粤ICP备XXXXXXXX号</a>`），否则可能被查
- 换服务商 = 重新"接入备案"；域名转出国外注册商且开 WHOIS 隐私可能被清备案号——知道即可

---

## 3. 国内网络环境适配（约 1 小时，必修）

国内服务器访问海外资源慢/不稳，三个镜像配好，之后畅通无阻：

### 3.1 npm 镜像（npmmirror）
```bash
pnpm config set registry https://registry.npmmirror.com
npm config set registry https://registry.npmmirror.com   # 保险起见都设
```

### 3.2 Docker 镜像加速器
- 登录阿里云容器镜像服务（https://cr.console.aliyun.com → 镜像加速器），拿你的专属加速地址 `https://xxxx.mirror.aliyuncs.com`
- 写入 `/etc/docker/daemon.json`：
  ```json
  { "registry-mirrors": ["https://xxxx.mirror.aliyuncs.com"] }
  ```
- 重启：`systemctl restart docker`，验证：`docker info | grep -A2 "Registry Mirrors"`
- （腾讯云用户：腾讯云容器镜像服务也有同样功能）

### 3.3 GitHub 加速（clone 慢时的方案）
- 方案 A（推荐，一劳永逸）：走代理——如果你有代理工具，SSH 或 HTTPS 走代理
- 方案 B：镜像站 `https://ghproxy.com/https://github.com/...`（第三方，稳定性看天，作备用）
- 方案 C：把代码托管到 Gitee（码云），从 Gitee clone（国内直连快）——**最稳的兜底**

---

## 4. 部署上线（备案通过后执行，约 3-4 小时）

### 4.1 准备
- 域名解析：Cloudflare → DNS → 添加 A 记录：`kb` → 服务器公网 IP（Proxy status 选 **DNS only 灰云**，简化证书流程）
- 确认 `dig kb.你的域名.com` 生效（几分钟到几小时）

### 4.2 服务器初始化
```bash
apt update && apt upgrade -y
timedatectl set-timezone Asia/Shanghai
curl -fsSL https://get.docker.com | sh        # 装 Docker（含 compose 插件）
apt install -y nginx
```

### 4.3 拉代码 + 构建
```bash
# 仓库先推到 GitHub（private）
cd /opt && git clone git@github.com:你的账号/你的仓库.git kb
cd kb
pnpm install          # 已配 npmmirror，快
pnpm build:web        # 前端产物 apps/web/dist
```

### 4.4 起后端（api + db）
- 确认 `apps/server/Dockerfile` 和根目录 `docker-compose.yml`（M0 week-03 已写好，直接用）
- 生产环境变量：VPS 上写 `.env` 文件（不入 git）：
  ```
  DATABASE_URL=postgresql://kb:<强密码>@db:5432/kb
  DEEPSEEK_API_KEY=...
  SILICONFLOW_API_KEY=...
  JWT_SECRET=<长随机串>
  ```
- compose 文件里把环境变量从 `.env` 注入（`env_file: .env`）
- 启动：
  ```bash
  docker compose up -d --build
  docker compose ps
  curl http://localhost:3000/health    # 应返回 {"status":"ok"}
  ```

### 4.5 前端 + nginx
- 前端 dist 放到 `/var/www/kb`：
  ```bash
  mkdir -p /var/www/kb
  cp -r /opt/kb/apps/web/dist/* /var/www/kb/
  ```
- 写 `/etc/nginx/sites-available/kb`：
  ```nginx
  server {
      listen 80;
      server_name kb.你的域名.com;

      root /var/www/kb;
      index index.html;

      location / {
          try_files $uri /index.html;
      }

      location /api/ {
          proxy_pass http://127.0.0.1:3000/;
          proxy_set_header Host $host;
          proxy_set_header X-Real-IP $remote_addr;
          proxy_buffering off;      # SSE 流式必需
      }
  }
  ```
  ```bash
  ln -s /etc/nginx/sites-available/kb /etc/nginx/sites-enabled/kb
  rm /etc/nginx/sites-enabled/default
  nginx -t && systemctl reload nginx
  ```

### 4.6 HTTPS 证书
```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d kb.你的域名.com -m 你的邮箱@example.com --agree-tos --redirect
systemctl status certbot.timer        # 自动续期定时器
certbot renew --dry-run               # 模拟续期，必须通过
```

### 4.7 端到端验收
- 浏览器 `https://kb.你的域名.com` 打开（锁图标）
- `https://kb.你的域名.com/api/health` 返回 ok
- 注册 → 建空间 → 上传 → 问答全流程走一遍
- 录屏存 `docs/retro/m5-deploy-demo.mp4`

---

## 5. 上线 Checklist（每次发布照着过）

- [ ] 代码已提交推送，VPS 上 `git pull` 或重新 clone
- [ ] `pnpm install`（npmmirror 生效）、`pnpm build:web` 无报错
- [ ] dist 已同步到 /var/www/kb
- [ ] `docker compose up -d --build` 成功，`docker compose ps` 全部 Up
- [ ] `curl localhost:3000/health` 返回 ok
- [ ] nginx -t 通过，reload 完成
- [ ] 证书：浏览器锁图标 + `certbot renew --dry-run` 通过
- [ ] 数据库备份任务已配置（M6 详细做，先有 crontab 占位）
- [ ] 日志看一眼无异常（`docker compose logs --tail 50 api`）

## 6. 常见坑

1. **备案期间解析访问** → 管局审核会驳回/警告；备案通过前域名保持不解析或解析到占位页
2. **镜像加速配了但没生效** → `systemctl restart docker` 后 `docker info` 确认；daemon.json 写错 JSON 会导致 docker 起不来（先 `docker info` 排错）
3. **npm 装包慢** → 确认 `pnpm config get registry` 输出 npmmirror
4. **证书签发失败** → 先 `dig kb.你的域名.com` 确认解析已生效；再检查 80 端口防火墙放行
5. **忘记挂备案号** → 管局抽查可能联系整改，首页 footer 加备案号链接
6. **内存不足 OOM** → 4G 加 2G swap：`fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`
