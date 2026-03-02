import WebSocket from 'ws';
import { StreamCallbacks } from './types';
/**
 * 会话状态
 */
interface SessionState {
    sessionId: string;
    model: string;
    lastUsed: number;
    inUse: boolean;
}
/**
 * 连接池中的连接项
 */
interface PooledConnection {
    ws: WebSocket;
    instanceId: string;
    sessions: Map<string, SessionState>;
    isReady: boolean;
    lastUsed: number;
    currentModel?: string;
}
/**
 * 会话连接池
 * 实现 WebSocket 连接复用和会话复用，大幅提升性能
 */
export declare class SessionPool {
    private connections;
    private readonly log;
    private cleanupInterval;
    /** 最大空闲连接数 */
    private readonly maxIdleConnections;
    /** 连接空闲超时（毫秒） */
    private readonly idleTimeout;
    /** 会话空闲超时（毫秒） */
    private readonly sessionIdleTimeout;
    /** 连接超时（毫秒） */
    private readonly connectTimeout;
    /** 请求超时（毫秒） */
    private readonly requestTimeout;
    constructor(logFn: (level: string, message: string, ...args: unknown[]) => void);
    /**
     * 获取或创建连接
     */
    getConnection(instanceId: string, port: number, configDir?: string): Promise<PooledConnection>;
    /**
     * 创建 WebSocket 连接
     */
    private createConnection;
    /**
     * 初始化连接（authenticate）
     */
    private initializeConnection;
    /**
     * 获取或创建会话
     */
    getOrCreateSession(pooled: PooledConnection, model: string, configDir?: string): Promise<string>;
    /**
     * 创建新会话
     */
    private createSession;
    /**
     * 发送 prompt 请求
     */
    sendPrompt(instanceId: string, port: number, prompt: string, model: string, callbacks: StreamCallbacks, configDir?: string): Promise<void>;
    /**
     * 发送消息
     */
    private sendMessage;
    /**
     * 处理会话更新
     */
    private handleSessionUpdate;
    /**
     * 模型名称映射
     */
    private readonly MODEL_ID_MAP;
    private mapModelId;
    /**
     * 启动清理定时器
     */
    private startCleanup;
    /**
     * 清理空闲连接和会话
     */
    private cleanup;
    /**
     * 关闭连接池
     */
    close(): void;
    /**
     * 获取连接池状态
     */
    getStats(): {
        connections: number;
        totalSessions: number;
        activeSessions: number;
    };
}
export {};
//# sourceMappingURL=sessionPool.d.ts.map