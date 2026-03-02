import WebSocket from 'ws';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { InstanceManager } from './instanceManager';
import { AccountStore } from './accountStore';
import { SessionPool } from './sessionPool';
import { 
  Instance, 
  LoadBalanceStrategy, 
  AcpMessage,
  StreamCallbacks,
  Account
} from './types';

/**
 * iFlow CLI settings 文件管理器
 * 参考 iflow-for-vscode 的 SettingsRepository 实现
 * 支持实例级别配置，不污染全局 ~/.iflow/settings.json
 */
class SettingsManager {
  private readonly settingsPath: string;
  private cachedSettings: Record<string, unknown> | null = null;
  private lastReadTime = 0;
  private readonly cacheTTL = 5000; // 5秒缓存

  constructor(
    private readonly log: (level: string, message: string, ...args: unknown[]) => void,
    instanceConfigDir?: string
  ) {
    // 使用实例级别配置目录，避免污染全局 ~/.iflow/settings.json
    if (instanceConfigDir) {
      this.settingsPath = path.join(instanceConfigDir, '.iflow', 'settings.json');
    } else {
      // 兼容旧逻辑，使用全局配置（不推荐）
      this.settingsPath = path.join(os.homedir(), '.iflow', 'settings.json');
    }
  }

  /**
   * 更新 settings 文件中的模型配置
   * 使用缓存减少 IO 操作
   */
  updateModel(model: string): void {
    try {
      const now = Date.now();
      
      // 使用缓存
      if (this.cachedSettings && now - this.lastReadTime < this.cacheTTL) {
        const modelId = this.mapModelId(model);
        if (this.cachedSettings.modelName === modelId) {
          // 缓存命中，无需写入
          return;
        }
      }

      const settingsDir = path.dirname(this.settingsPath);
      if (!fs.existsSync(settingsDir)) {
        fs.mkdirSync(settingsDir, { recursive: true });
      }

      let settings: Record<string, unknown> = {};
      if (fs.existsSync(this.settingsPath)) {
        const content = fs.readFileSync(this.settingsPath, 'utf-8');
        try {
          settings = JSON.parse(content);
        } catch {
          settings = {};
        }
      }

      const modelId = this.mapModelId(model);
      if (settings.modelName !== modelId) {
        settings.modelName = modelId;
        fs.writeFileSync(this.settingsPath, JSON.stringify(settings, null, 2), 'utf-8');
        this.log('info', `[Settings] Updated modelName to: ${modelId}`);
      }

      // 更新缓存
      this.cachedSettings = settings;
      this.lastReadTime = now;
    } catch (err) {
      this.log('error', `[Settings] Failed to update model:`, err);
    }
  }

  /**
   * 模型名称到 iFlow CLI 模型 ID 的映射
   */
  private readonly MODEL_ID_MAP: Record<string, string> = {
    'GLM-4.7': 'glm-4.7',
    'GLM-5': 'glm-5',
    'DeepSeek-V3.2': 'deepseek-v3.2-chat',
    'iFlow-ROME-30BA3B(Preview)': 'iFlow-ROME-30BA3B',
    'Qwen3-Coder-Plus': 'qwen3-coder-plus',
    'Kimi-K2-Thinking': 'kimi-k2-thinking',
    'MiniMax-M2.5': 'minimax-m2.5',
    'MiniMax-M2.1': 'minimax-m2.1',
    'Kimi-K2-0905': 'kimi-k2-0905',
    'Kimi-K2.5': 'kimi-k2.5',
  };

  private mapModelId(model: string): string {
    return this.MODEL_ID_MAP[model] || model;
  }
}

/**
 * 负载均衡器
 */
export class LoadBalancer {
  private roundRobinIndex = 0;
  /** 实例配置目录映射，用于支持实例级别配置 */
  private readonly instanceConfigDirs: Map<string, string> = new Map();
  /** 会话连接池 */
  private readonly sessionPool: SessionPool;
  /** SettingsManager 缓存 */
  private readonly settingsManagers: Map<string, SettingsManager> = new Map();

  constructor(
    private instanceManager: InstanceManager,
    private accountStore: AccountStore,
    private strategy: LoadBalanceStrategy,
    private readonly log: (level: string, message: string, ...args: unknown[]) => void
  ) {
    this.sessionPool = new SessionPool(log);
  }

  /**
   * 注册实例配置目录
   */
  registerInstanceConfigDir(instanceId: string, configDir: string): void {
    this.instanceConfigDirs.set(instanceId, configDir);
  }

  /**
   * 获取实例的 SettingsManager（带缓存）
   */
  private getSettingsManager(instanceId: string): SettingsManager {
    let manager = this.settingsManagers.get(instanceId);
    if (!manager) {
      const configDir = this.instanceConfigDirs.get(instanceId);
      manager = new SettingsManager(this.log, configDir);
      this.settingsManagers.set(instanceId, manager);
    }
    return manager;
  }

  /**
   * 选择最优实例
   */
  async selectInstance(): Promise<{ instance: Instance; account: Account } | null> {
    const availableInstances = this.instanceManager.getAvailableInstances();

    if (availableInstances.length === 0) {
      // 尝试启动新实例
      const accounts = this.accountStore.getEnabledAccounts();
      
      for (const account of accounts) {
        // 检查该账户是否已有实例在运行
        const existingInstances = this.instanceManager.getInstancesByAccount(account.id);
        if (existingInstances.length === 0) {
          try {
            this.log('info', `Starting new instance for account ${account.name}`);
            const instance = await this.instanceManager.startInstance(account);
            // 注册实例配置目录，支持实例级别配置
            if (instance.configDir) {
              this.registerInstanceConfigDir(instance.instanceId, instance.configDir);
            }
            return { instance, account };
          } catch (error) {
            this.log('error', `Failed to start instance for account ${account.name}:`, error);
            continue;
          }
        }
      }

      return null;
    }

    let selectedInstance: Instance;

    switch (this.strategy) {
      case 'round-robin':
        selectedInstance = this.roundRobinSelect(availableInstances);
        break;
      case 'least-connections':
        selectedInstance = this.leastConnectionsSelect(availableInstances);
        break;
      case 'random':
        selectedInstance = this.randomSelect(availableInstances);
        break;
      case 'weighted':
        selectedInstance = this.weightedSelect(availableInstances);
        break;
      default:
        selectedInstance = availableInstances[0];
    }

    // 获取账户信息
    const account = this.accountStore.getAccount(selectedInstance.accountId);
    if (!account) {
      this.log('error', `Account ${selectedInstance.accountId} not found`);
      return null;
    }

    return { instance: selectedInstance, account };
  }

  /**
   * 轮询选择
   */
  private roundRobinSelect(instances: Instance[]): Instance {
    const instance = instances[this.roundRobinIndex % instances.length];
    this.roundRobinIndex++;
    return instance;
  }

  /**
   * 最少连接选择
   */
  private leastConnectionsSelect(instances: Instance[]): Instance {
    return instances.reduce((min, curr) => 
      curr.currentRequests < min.currentRequests ? curr : min
    );
  }

  /**
   * 随机选择
   */
  private randomSelect(instances: Instance[]): Instance {
    return instances[Math.floor(Math.random() * instances.length)];
  }

  /**
   * 加权选择（基于使用次数反比）
   */
  private weightedSelect(instances: Instance[]): Instance {
    return this.leastConnectionsSelect(instances);
  }

  /**
   * 发送请求并处理响应
   * 使用连接池复用 WebSocket 连接和会话
   */
  async sendRequest(
    instanceId: string,
    prompt: string,
    model: string,
    callbacks: StreamCallbacks
  ): Promise<void> {
    const instance = this.instanceManager.getInstance(instanceId);
    if (!instance) {
      throw new Error(`Instance ${instanceId} not found`);
    }

    this.log('info', `[ACP] Sending request with model: ${model}`);
    
    // 更新 settings 中的模型配置（使用缓存的 SettingsManager）
    const settingsManager = this.getSettingsManager(instanceId);
    settingsManager.updateModel(model);
    
    this.instanceManager.incrementRequests(instanceId);
    instance.lastHeartbeat = new Date().toISOString();

    const configDir = this.instanceConfigDirs.get(instanceId);

    try {
      // 使用连接池发送请求
      await this.sessionPool.sendPrompt(
        instanceId,
        instance.port,
        prompt,
        model,
        callbacks,
        configDir
      );
    } finally {
      this.instanceManager.decrementRequests(instanceId);
    }
  }

  /**
   * 获取连接池状态
   */
  getPoolStats(): {
    connections: number;
    totalSessions: number;
    activeSessions: number;
  } {
    return this.sessionPool.getStats();
  }

  /**
   * 关闭连接池
   */
  closePool(): void {
    this.sessionPool.close();
  }
}
