# v1.1 展望与查缺补漏指引（2027-03 试水窗口之后）

> 本文档是"v1.0 上线之后"的路线图，以及 PLAN.md §3 砍掉清单的补学入口。
> 原则：v1.0 上线并完成 M6 评估迭代之前，**不开始 v1.1**。先把 v1.0 打磨到小圈子真正在用。

## v1.1 特性优先级（按此顺序做）

| 优先级 | 特性 | 学习主题 | 入口 |
|--------|------|----------|------|
| P0 | **KB 工具调用 Agent**（LangGraph.js） | Agent 核心：状态图/工具调用/多步推理 | js.langchain.com/docs 的 LangGraph 部分 |
| P0 | **MCP Server 把知识库服务化** | Model Context Protocol：Server/Client/工具协议 | modelcontextprotocol.io；TypeScript SDK |
| P1 | 增量索引（文档增删改局部同步） | 变更检测/局部重建/队列 | PLAN §3 |
| P1 | Query Rewrite（问句纠错/语义拓展） | Prompt 工程进阶 | PLAN §3 |
| P1 | 文档级权限 | RBAC 进阶：行级权限/ACL | PLAN §3 |
| P2 | 多格式解析（PDF/Word） | 解析器选型（unpdf/mammoth） | PLAN §3 |
| P2 | RAGAS 量化评估 | 评估框架（Python 阅读级脚本即可） | PLAN §3 |
| P2 | 可观测平台（LangFuse 自托管或类似） | LLM 追踪/成本分析 | PLAN §3 |

## Agent 学习路径（v1.1 核心，接 M4 的 Function Calling 种子）

1. **工具调用（Tool Use）**：M4 已埋种子 → 完整实现一个 `search_knowledge` 工具
2. **LangGraph.js**：状态图概念（节点/边/状态）→ 单 Agent 带工具 → 循环与条件分支
3. **MCP**：理解协议（JSON-RPC 2.0、resources/tools/prompts）→ 用 TypeScript SDK 写一个把知识库检索暴露为工具的 MCP Server → 在 Claude/Cursor/自家 Agent 里连接验证
4. 多 Agent 框架（CrewAI/AutoGen 等）只读概念，不实操（PLAN §3）

## 查缺补漏指引（对应 PLAN §3 砍掉清单）

完成 v1.0 后，对照下表逐项确认"是否已掌握"，未掌握的按入口补学：

| 砍掉项 | 判断标准（能讲清即算补上） |
|--------|------------------------------|
| 增量索引 | 能说出"整篇重建"在什么量级下不可接受；能设计简单的变更检测方案 |
| Query Rewrite | 能设计一个改写 prompt 并说明收益与风险 |
| 层级化权限 | 能讲 RBAC 与 ACL 的区别；能设计文档级权限表 |
| RAGAS | 能讲 recall/precision/faithfulness 三个指标各衡量什么 |
| 可观测平台 | 能说出 trace/span 的概念；知道 LangSmith/LangFuse 各自的定位 |
| 多 Agent 框架 | 能讲 CrewAI 的 role/task/process 概念模型（不实操） |
| vLLM/Ollama | 能说出本地部署与 API 的取舍（成本/延迟/显存） |
| GPTCache | 能讲语义缓存的适用场景与失效风险 |
| A2A 协议 | 知道它与 MCP 的分工（Agent 间 vs Agent-工具） |
| Python 深学 | 维持阅读级：能读懂 LangChain Python 教程并翻译成 TS 实现 |

## 求职准备（2027-03 试水窗口，v1.0 上线后启动）

- [ ] 项目讲稿：10 分钟版本（问题→架构→难点→结果）录屏练习
- [ ] 技术博客：把 M2/M3/M6 复盘改写成 2-3 篇中文博客（项目自举的公开证据）
- [ ] 面试问题集：RAG 原理/混合检索/幻觉控制/部署运维——对着 docs/learning 复习
- [ ] 远程求职材料：简历项目描述（数据指标：文档数/检索延迟/评估分数）
