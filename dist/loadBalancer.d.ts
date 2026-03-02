import { InstanceManager } from './instanceManager';
import { AccountStore } from './accountStore';
import { Instance, LoadBalanceStrategy, StreamCallbacks, Account } from './types';
/**
 * 负载均衡器
 */
export declare class LoadBalancer {
    private instanceManager;
    private accountStore;
    private strategy;
    private readonly log;
    private roundRobinIndex;
    /** 实例配置目录映射，用于支持实例级别配置 */
    private readonly instanceConfigDirs;
    /** 会话连接池 */
    private readonly sessionPool;
    /** SettingsManager 缓存 */
    private readonly settingsManagers;
    constructor(instanceManager: InstanceManager, accountStore: AccountStore, strategy: LoadBalanceStrategy, log: (level: string, message: string, ...args: unknown[]) => void);
    /**
     * 注册实例配置目录
     */
    registerInstanceConfigDir(instanceId: string, configDir: string): void;
    /**
     * 获取实例的 SettingsManager（带缓存）
     */
    private getSettingsManager;
    /**
     * 选择最优实例
     */
    selectInstance(): Promise<{
        instance: Instance;
        account: Account;
    } | null>;
    /**
     * 轮询选择
     */
    private roundRobinSelect;
    /**
     * 最少连接选择
     */
    private leastConnectionsSelect;
    /**
     * 随机选择
     */
    private randomSelect;
    /**
     * 加权选择（基于使用次数反比）
     */
    private weightedSelect;
    /**
     * 发送请求并处理响应
     * 使用连接池复用 WebSocket 连接和会话
     */
    sendRequest(instanceId: string, prompt: string, model: string, callbacks: StreamCallbacks): Promise<void>;
    /**
     * 获取连接池状态
     */
    getPoolStats(): {
        connections: number;
        totalSessions: number;
        activeSessions: number;
    };
    /**
     * 关闭连接池
     */
    closePool(): void;
}
//# sourceMappingURL=loadBalancer.d.ts.map