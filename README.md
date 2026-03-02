# iFlow Multi-Account Proxy

基于 **iFlow CLI ACP 协议** 的多账户代理服务，支持多账户管理、负载均衡和连接池优化。

> 🙏 **特别感谢 [iFlow](https://github.com/iflow-ai)** 提供强大的 ACP (Agent Communication Protocol) 协议支持，使得多账号管理和高性能代理成为可能。

## 功能特性

- ✅ **多账户管理**：支持配置多个 iFlow 账户，独立配置 Token、Base URL 和默认模型
- ✅ **账号级别模型配置**：每个账号可配置独立的默认模型，请求未指定模型时自动使用
- ✅ **实例级别配置隔离**：每个实例使用独立配置目录，不污染全局 `~/.iflow/settings.json`
- ✅ **负载均衡**：支持轮询、最少连接、加权、随机等策略
- ✅ **OpenAI 兼容 API**：标准 OpenAI API 接口，无缝对接现有应用
- ✅ **ACP 协议支持**：基于 iFlow CLI 的 ACP 协议，实现高效通信
- ✅ **连接池优化**：WebSocket 连接复用 + 会话复用，大幅提升性能
- ✅ **自动实例管理**：自动启动和管理 iFlow CLI 实例
- ✅ **Web 管理界面**：可视化的账户和实例管理

## 支持的模型

| 模型 | 上下文窗口 |
|------|-----------|
| GLM-4.7 | 200K |
| GLM-5 | 200K |
| DeepSeek-V3.2 | 128K |
| iFlow-ROME-30BA3B(Preview) | 256K |
| Qwen3-Coder-Plus | 256K |
| Kimi-K2-Thinking | 256K |
| Kimi-K2-0905 | 256K |
| Kimi-K2.5 | 262K |
| MiniMax-M2.5 | 128K |
| MiniMax-M2.1 | 128K |

## 快速开始

### 前提条件

```bash
# 安装 iFlow CLI
npm install -g @iflow-ai/iflow-cli
```

### 安装依赖

```bash
cd iflow-multi-account-proxy
npm install
```

### 构建项目

```bash
npm run build
```

### 启动服务

```bash
npm start
```

### 开发模式

```bash
npm run dev
```

## 配置

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| PORT | 服务端口 | 3000 |
| LB_STRATEGY | 负载均衡策略 | least-connections |
| BASE_PORT | 实例启动基础端口 | 8091 |
| MAX_INSTANCES | 最大实例数 | 10 |
| INSTANCE_IDLE_TIMEOUT | 实例空闲超时（秒） | 300 |
| REQUEST_TIMEOUT | 请求超时（毫秒） | 120000 |
| ADMIN_PASSWORD | 管理界面密码 | - |
| DATABASE_PATH | 数据存储路径 | ./data |
| LOG_LEVEL | 日志级别 | info |

### 负载均衡策略

- `round-robin`：轮询
- `least-connections`：最少连接（推荐）
- `weighted`：加权
- `random`：随机

### 账户配置字段

| 字段 | 说明 | 必填 |
|------|------|------|
| name | 账户名称 | ✅ |
| token | iFlow API Token | ✅ |
| baseUrl | API 基础 URL | 默认 `https://apis.iflow.cn/v1` |
| defaultModel | 默认模型（请求未指定时使用） | ❌ |
| enabled | 是否启用 | 默认 `true` |
| description | 备注说明 | ❌ |

## API 端点

### OpenAI 兼容 API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/v1/models` | GET | 列出可用模型 |
| `/v1/chat/completions` | POST | 聊天完成 |
| `/health` | GET | 健康检查 |

### 管理 API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/admin/accounts` | GET | 获取账户列表 |
| `/admin/accounts` | POST | 添加账户 |
| `/admin/accounts/:id` | PUT | 更新账户 |
| `/admin/accounts/:id` | DELETE | 删除账户 |
| `/admin/instances` | GET | 获取实例列表 |
| `/admin/instances/start` | POST | 启动实例 |
| `/admin/instances/:id/stop` | POST | 停止实例 |
| `/admin/stats` | GET | 获取统计信息 |
| `/admin/config` | GET | 获取配置 |

## Web 管理界面

访问 `http://localhost:3000/admin` 打开管理界面：

- 添加/编辑/删除账户
- 为每个账户配置默认模型
- 查看和管理实例
- 查看统计信息
- 查看系统配置

## 使用示例

### Python (OpenAI SDK)

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:3000/v1",
    api_key="not-needed"
)

# 不指定模型，使用账户配置的默认模型
response = client.chat.completions.create(
    messages=[
        {"role": "user", "content": "你好！"}
    ],
    stream=True
)

for chunk in response:
    if chunk.choices[0].delta.content:
        print(chunk.choices[0].delta.content, end="")
```

### 指定模型

```python
# 显式指定模型
response = client.chat.completions.create(
    model="DeepSeek-V3.2",
    messages=[
        {"role": "user", "content": "你好！"}
    ]
)
```

### cURL

```bash
curl http://localhost:3000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "GLM-5",
    "messages": [{"role": "user", "content": "你好！"}],
    "stream": false
  }'
```

## 架构说明

### 基于 ACP 协议的多账号架构

本项目基于 **iFlow CLI 的 ACP (Agent Communication Protocol)** 协议实现多账号代理。ACP 是 iFlow 提供的标准化通信协议，支持通过 WebSocket 进行高效的请求-响应通信。

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Web 管理界面 (localhost:3000/admin)                │
│                    (账户配置、模型设置、状态监控、负载查看)                    │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           多账户代理服务 (Port 3000)                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────────┐  │
│  │  账户管理器   │  │  负载均衡器   │  │  会话连接池   │  │ OpenAI API适配 │  │
│  │ AccountStore │  │ LoadBalancer │  │ SessionPool  │  │  routes.ts     │  │
│  └──────────────┘  └──────────────┘  └──────────────┘  └────────────────┘  │
│                                                                              │
│  核心组件:                                                                   │
│  • SettingsManager - 实例级别配置管理，支持账号默认模型                       │
│  • SessionPool - WebSocket 连接复用 + 会话复用，性能提升 10-20 倍            │
│  • InstanceManager - iFlow CLI 实例生命周期管理                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                    ┌───────────────────┼───────────────────┐
                    ▼                   ▼                   ▼
┌─────────────────────────┐ ┌─────────────────────────┐ ┌─────────────────────────┐
│   iflow-cli Instance #1 │ │   iflow-cli Instance #2 │ │   iflow-cli Instance #N │
│   ┌─────────────────┐   │ │   ┌─────────────────┐   │ │   ┌─────────────────┐   │
│   │  Account A      │   │ │   │  Account B      │   │ │   │  Account N      │   │
│   │  Token: sk-xxx  │   │ │   │  Token: sk-yyy  │   │ │   │  Token: sk-zzz  │   │
│   │  Model: GLM-5   │   │ │   │  Model: DeepSeek│   │ │   │  Model: Qwen    │   │
│   └─────────────────┘   │ │   └─────────────────┘   │ │   └─────────────────┘   │
│                         │ │                         │ │                         │
│   ┌─────────────────┐   │ │   ┌─────────────────┐   │ │   ┌─────────────────┐   │
│   │ ACP Server      │   │ │   │ ACP Server      │   │ │   │ ACP Server      │   │
│   │ ws://:8091/acp  │   │ │   │ ws://:8092/acp  │   │ │   │ ws://:809N/acp  │   │
│   └─────────────────┘   │ │   └─────────────────┘   │ │   └─────────────────┘   │
│                         │ │                         │ │                         │
│   Config Dir:           │ │   Config Dir:           │ │   Config Dir:           │
│   %TEMP%/.../inst_A/    │ │   %TEMP%/.../inst_B/    │ │   %TEMP%/.../inst_N/    │
│   .iflow/settings.json  │ │   .iflow/settings.json  │ │   .iflow/settings.json  │
└─────────────────────────┘ └─────────────────────────┘ └─────────────────────────┘
```

### 配置隔离架构

每个 iFlow CLI 实例使用独立的配置目录，互不干扰：

```
%TEMP%/iflow-multi-proxy/
├── inst_acc_xxx_1234567890/
│   └── .iflow/
│       └── settings.json    # 账户A配置 (token, baseUrl, modelName)
├── inst_acc_yyy_1234567891/
│   └── .iflow/
│       └── settings.json    # 账户B配置 (token, baseUrl, modelName)
└── inst_acc_zzz_1234567892/
    └── .iflow/
        └── settings.json    # 账户N配置 (token, baseUrl, modelName)
```

### ACP 协议通信流程

```
客户端请求 → 代理服务 → 选择实例 → 获取/创建连接 → 获取/创建会话 → 发送 prompt
                                           ↓
                                    WebSocket 连接池
                                           ↓
                              ┌─────────────────────────┐
                              │  复用连接检查            │
                              │  • 连接是否有效？        │
                              │  • 会话是否可用？        │
                              │  • 模型是否匹配？        │
                              └─────────────────────────┘
                                    ↓           ↓
                               复用连接      创建新连接
                                    ↓           ↓
                              ┌─────────────────────────┐
                              │  ACP 协议交互           │
                              │  1. initialize          │
                              │  2. authenticate        │
                              │  3. session/new         │
                              │  4. session/set_mode    │
                              │  5. session/set_model   │
                              │  6. session/set_think   │
                              │  7. session/prompt      │
                              │  8. session/update (流) │
                              └─────────────────────────┘
```

### 模型选择优先级

```
请求中的 model 参数 > 账户配置的 defaultModel > 系统默认模型 (GLM-5)
```

## 性能优化

### 连接池优化效果

| 指标 | 优化前 | 优化后 | 提升 |
|------|--------|--------|------|
| 首次请求延迟 | ~2-3秒 | ~2-3秒 | 无变化 |
| 后续请求延迟 | ~2-3秒 | **~0.1-0.3秒** | **10-20倍** |
| 单实例并发 | 1 | **5** | **5倍** |
| WebSocket 连接 | 每次新建 | **复用** | 显著降低 |

### 优化措施

1. **WebSocket 连接池**：复用连接，避免每次请求创建新连接
2. **会话复用**：相同模型的会话可重复使用，跳过初始化流程
3. **配置缓存**：SettingsManager 添加 5 秒缓存，减少文件 IO
4. **并发提升**：单实例 maxConcurrency 从 1 提升到 5

## 目录结构

```
iflow-multi-account-proxy/
├── src/
│   ├── index.ts           # 服务入口
│   ├── types.ts           # 类型定义
│   ├── models.ts          # 模型配置
│   ├── accountStore.ts    # 账户存储
│   ├── instanceManager.ts # 实例管理
│   ├── loadBalancer.ts    # 负载均衡 + SettingsManager
│   ├── sessionPool.ts     # 连接池（核心优化）
│   ├── routes.ts          # API 路由
│   └── public/
│       └── index.html     # Web 管理界面
├── data/
│   └── accounts.json      # 账户数据
├── dist/                  # 编译输出
├── package.json
├── tsconfig.json
└── README.md
```

## 注意事项

1. **前提条件**：需要预先安装 iFlow CLI (`npm install -g @iflow-ai/iflow-cli`)
2. **配置隔离**：每个实例使用独立配置目录，不会修改全局 `~/.iflow/settings.json`
3. **资源消耗**：每个实例会占用一个端口和一定内存，建议根据实际需求配置最大实例数
4. **并发限制**：使用连接池后，单实例可支持 5 个并发请求

## 致谢

本项目基于以下开源项目和技术构建：

- **[iFlow](https://github.com/iflow-ai)** - 提供 ACP 协议和 iFlow CLI，是本项目的核心依赖
- **[iFlow CLI](https://www.npmjs.com/package/@iflow-ai/iflow-cli)** - 强大的命令行工具，支持多模型切换和 ACP 协议
- **Express.js** - Web 框架
- **ws** - WebSocket 客户端

特别感谢 iFlow 团队提供的优秀工具和协议支持！

## 许可证

MIT