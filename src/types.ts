/**
 * 账户配置接口
 */
export interface Account {
  /** 账户ID */
  id: string;
  /** 账户名称 */
  name: string;
  /** API Token */
  token: string;
  /** API Base URL */
  baseUrl: string;
  /** 是否启用 */
  enabled: boolean;
  /** 创建时间 */
  createdAt: string;
  /** 更新时间 */
  updatedAt: string;
  /** 最后使用时间 */
  lastUsedAt?: string;
  /** 使用次数 */
  usageCount: number;
  /** 备注 */
  description?: string;
  /** 权重（用于加权负载均衡） */
  weight?: number;
  /** 默认模型（账号级别模型配置） */
  defaultModel?: string;
}

/**
 * iFlow CLI 实例状态
 */
export interface Instance {
  /** 实例ID */
  instanceId: string;
  /** 账户ID */
  accountId: string;
  /** 端口号 */
  port: number;
  /** 进程ID */
  pid?: number;
  /** 状态 */
  status: 'starting' | 'running' | 'stopping' | 'stopped' | 'error';
  /** WebSocket 连接状态 */
  wsConnected: boolean;
  /** 当前并发请求数 */
  currentRequests: number;
  /** 最大并发数（建议 3-5，使用连接池可支持更高并发） */
  maxConcurrency: number;
  /** 最后心跳时间 */
  lastHeartbeat?: string;
  /** 错误信息 */
  errorMessage?: string;
  /** 启动时间 */
  startedAt?: string;
  /** 实例配置目录路径 */
  configDir?: string;
}

/**
 * 负载均衡策略
 */
export type LoadBalanceStrategy = 'round-robin' | 'least-connections' | 'weighted' | 'random';

/**
 * 服务配置
 */
export interface ServerConfig {
  /** 服务端口 */
  port: number;
  /** 负载均衡策略 */
  loadBalanceStrategy: LoadBalanceStrategy;
  /** 实例启动基础端口 */
  basePort: number;
  /** 最大实例数 */
  maxInstances: number;
  /** 实例空闲超时（秒） */
  instanceIdleTimeout: number;
  /** 请求超时（毫秒） */
  requestTimeout: number;
  /** 心跳间隔（秒） */
  heartbeatInterval: number;
  /** 管理界面密码 */
  adminPassword?: string;
  /** 数据存储路径 */
  databasePath: string;
  /** 日志级别 */
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

/**
 * 默认服务配置
 */
export const defaultServerConfig: ServerConfig = {
  port: parseInt(process.env.PORT || '3000', 10),
  loadBalanceStrategy: (process.env.LB_STRATEGY as LoadBalanceStrategy) || 'least-connections',
  basePort: parseInt(process.env.BASE_PORT || '8091', 10),
  maxInstances: parseInt(process.env.MAX_INSTANCES || '10', 10),
  instanceIdleTimeout: parseInt(process.env.INSTANCE_IDLE_TIMEOUT || '300', 10),
  requestTimeout: parseInt(process.env.REQUEST_TIMEOUT || '120000', 10),
  heartbeatInterval: 30,
  databasePath: process.env.DATABASE_PATH || './data',
  logLevel: (process.env.LOG_LEVEL as ServerConfig['logLevel']) || 'info',
};

/**
 * ACP 消息类型
 */
export interface AcpMessage {
  jsonrpc: '2.0';
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/**
 * OpenAI 请求类型
 */
export interface ChatCompletionRequest {
  model?: string;
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string | Array<{ type: 'text'; text: string }>;
  }>;
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  prompt?: string;  // 支持简化输入
}

/**
 * OpenAI 响应类型
 */
export interface ChatCompletionResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: 'assistant';
      content: string;
    };
    finish_reason: 'stop' | 'length' | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/**
 * 流式响应块
 */
export interface ChatCompletionChunk {
  id: string;
  object: 'chat.completion.chunk';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: {
      role?: 'assistant';
      content?: string;
    };
    finish_reason: 'stop' | 'length' | null;
  }>;
}

/**
 * 流式响应回调
 */
export interface StreamCallbacks {
  onText: (text: string) => void;
  onThinking?: (thinking: string) => void;
  onToolStart?: (name: string, input: Record<string, unknown>) => void;
  onToolEnd?: (status: 'completed' | 'error') => void;
  onUsage?: (usage: { promptTokens?: number; completionTokens?: number; totalTokens?: number }) => void;
  onComplete: () => void;
  onError: (error: string) => void;
}

/**
 * 统计信息
 */
export interface Stats {
  totalAccounts: number;
  enabledAccounts: number;
  runningInstances: number;
  totalRequests: number;
  accounts?: Account[];
}