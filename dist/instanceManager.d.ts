import WebSocket from 'ws';
import { Account, Instance } from './types';
/**
 * iFlow CLI 实例管理器
 */
export declare class InstanceManager {
    private basePort;
    private requestTimeout;
    private instances;
    private processes;
    private wsConnections;
    private nextPort;
    private readonly log;
    constructor(basePort: number, requestTimeout: number, logFn?: (level: string, message: string, ...args: unknown[]) => void);
    /**
     * 查找 iFlow CLI 可执行文件
     */
    private findIFlowCli;
    /**
     * 检查端口是否可用
     */
    private isPortAvailable;
    /**
     * 获取下一个可用端口
     */
    private getNextAvailablePort;
    /**
     * 启动 iFlow CLI 实例
     */
    startInstance(account: Account): Promise<Instance>;
    /**
     * 等待实例就绪
     */
    private waitForReady;
    /**
     * 获取实例的 WebSocket 连接
     */
    getConnection(instanceId: string): Promise<WebSocket>;
    /**
     * 停止实例
     */
    stopInstance(instanceId: string): Promise<void>;
    /**
     * 获取实例状态
     */
    getInstance(instanceId: string): Instance | undefined;
    /**
     * 获取所有实例
     */
    getAllInstances(): Instance[];
    /**
     * 获取账户的所有实例
     */
    getInstancesByAccount(accountId: string): Instance[];
    /**
     * 获取可用实例（运行中且未达到最大并发）
     */
    getAvailableInstances(): Instance[];
    /**
     * 增加请求计数
     */
    incrementRequests(instanceId: string): void;
    /**
     * 减少请求计数
     */
    decrementRequests(instanceId: string): void;
    /**
     * 停止所有实例
     */
    stopAll(): Promise<void>;
    /**
     * 获取运行中的实例数量
     */
    getRunningCount(): number;
    /**
     * 获取总请求数
     */
    getTotalRequests(): number;
}
//# sourceMappingURL=instanceManager.d.ts.map