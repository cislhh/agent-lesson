# Mission: 落地一个可交付的 RAG 知识库平台

## Why

通过亲手落地一个"类火山引擎知识库 RAG 平台"（React19 + langchainjs + NestJS，TS 全栈），驱动学习 **AI 方向 + 后端方向**，最终达到**可独立交付**的能力——能自己把一个真实产品从零做到上线、能讲清楚每个模块在干什么。项目有真实用户（自己 + 小圈子），不是玩具。

## Success looks like

- 26 周内 v1.0 上线：本地全链路演示 → 国内 VPS + ICP 备案 → 小圈子内测（验收 = 能演示，录屏存 `docs/retro/`）
- 每个学习点落成代码/演示/笔记，且**能讲清楚**（纪律：学 → 做 → 演示 → 讲）
- 2027-03（金三银四）可试水求职窗口，可弹性至 2027-06；不赶工
- 排错、面试、发现 AI 写的代码有错——都靠"能讲清楚"这个能力

## Constraints

- 时间：~13.5h/周（工作日隔天 3h 概念/笔记 + 周末 3h×2 整块开发）；到 2027-03 ≈ 400h
- 技术：TS 一条路（langchainjs / LangGraph.js / NestJS）；Python 仅阅读级（≤40h，能读懂、能迁移成 TS）
- 部署**后置**：M0–M4 纯本地开发，第 20 周才买国内 VPS + 发起备案；M0 只学概念不部署
- 模型：DeepSeek 官方（生成）+ BGE-M3（embedding）+ BGE-reranker-v2-m3（rerank），硅基流动
- 向量库：pgvector；ORM：Prisma；前端：Vite + React19 纯 SPA
- 交流语言：中文；笔记一律进仓库 `docs/`（M2 起自举为平台第一批语料）

## Out of scope

- Python 深学（FastAPI 等）、CrewAI/AutoGen/MetaGPT 实操、vLLM/Ollama 部署、语义缓存、A2A
- v1.1 之前不碰：增量索引、多格式解析（Word/PDF）、Query Rewrite、RAGAS 量化评估、文档级权限、多 Agent/MCP（v1.0 只在 prompt/工具设计埋种子）
- 公开注册/多租户上线（v1.0 只预留架构）

> 权威记录在 `PLAN.md`（决策/范围/砍掉清单/里程碑），本文件只做教学罗盘。
