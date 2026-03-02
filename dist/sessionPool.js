"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionPool = void 0;
const ws_1 = __importDefault(require("ws"));
/**
 * 会话连接池
 * 实现 WebSocket 连接复用和会话复用，大幅提升性能
 */
class SessionPool {
    constructor(logFn) {
        this.connections = new Map();
        this.cleanupInterval = null;
        /** 最大空闲连接数 */
        this.maxIdleConnections = 5;
        /** 连接空闲超时（毫秒） */
        this.idleTimeout = 60000;
        /** 会话空闲超时（毫秒） */
        this.sessionIdleTimeout = 300000;
        /** 连接超时（毫秒） */
        this.connectTimeout = 10000;
        /** 请求超时（毫秒） */
        this.requestTimeout = 120000;
        /**
         * 模型名称映射
         */
        this.MODEL_ID_MAP = {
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
        this.log = logFn;
        this.startCleanup();
    }
    /**
     * 获取或创建连接
     */
    async getConnection(instanceId, port, configDir) {
        let pooled = this.connections.get(instanceId);
        // 检查连接是否有效
        if (pooled && pooled.ws.readyState === ws_1.default.OPEN) {
            pooled.lastUsed = Date.now();
            return pooled;
        }
        // 创建新连接
        this.log('info', `[Pool] Creating new connection for instance ${instanceId}`);
        const ws = await this.createConnection(port);
        pooled = {
            ws,
            instanceId,
            sessions: new Map(),
            isReady: false,
            lastUsed: Date.now(),
        };
        this.connections.set(instanceId, pooled);
        // 初始化连接
        await this.initializeConnection(pooled, configDir);
        return pooled;
    }
    /**
     * 创建 WebSocket 连接
     */
    async createConnection(port) {
        return new Promise((resolve, reject) => {
            const ws = new ws_1.default(`ws://localhost:${port}/acp`);
            const timeout = setTimeout(() => {
                ws.close();
                reject(new Error('Connection timeout'));
            }, this.connectTimeout);
            ws.on('open', () => {
                clearTimeout(timeout);
                resolve(ws);
            });
            ws.on('error', (err) => {
                clearTimeout(timeout);
                reject(err);
            });
        });
    }
    /**
     * 初始化连接（authenticate）
     */
    async initializeConnection(pooled, configDir) {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('Initialize timeout'));
            }, this.connectTimeout);
            const handleMessage = (data) => {
                const dataStr = data.toString();
                if (!dataStr.startsWith('{'))
                    return;
                try {
                    const message = JSON.parse(dataStr);
                    if (message.id === 1) {
                        // initialize 响应
                        const result = message.result;
                        if (!result?.isAuthenticated) {
                            // 发送认证
                            this.sendMessage(pooled.ws, {
                                jsonrpc: '2.0',
                                id: 2,
                                method: 'authenticate',
                                params: { methodId: 'iflow' }
                            });
                        }
                        else {
                            // 已认证，完成初始化
                            pooled.ws.off('message', handleMessage);
                            pooled.isReady = true;
                            clearTimeout(timeout);
                            resolve();
                        }
                    }
                    else if (message.id === 2) {
                        // authenticate 响应
                        pooled.ws.off('message', handleMessage);
                        pooled.isReady = true;
                        clearTimeout(timeout);
                        resolve();
                    }
                }
                catch {
                    // ignore parse errors
                }
            };
            pooled.ws.on('message', handleMessage);
            // 发送初始化请求
            this.sendMessage(pooled.ws, {
                jsonrpc: '2.0',
                id: 1,
                method: 'initialize',
                params: {
                    protocolVersion: 1,
                    clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
                },
            });
        });
    }
    /**
     * 获取或创建会话
     */
    async getOrCreateSession(pooled, model, configDir) {
        // 查找可复用的会话
        for (const [sessionId, state] of pooled.sessions) {
            if (state.model === model && !state.inUse && Date.now() - state.lastUsed < this.sessionIdleTimeout) {
                state.inUse = true;
                state.lastUsed = Date.now();
                this.log('info', `[Pool] Reusing session ${sessionId} for model ${model}`);
                return sessionId;
            }
        }
        // 创建新会话
        this.log('info', `[Pool] Creating new session for model ${model}`);
        return this.createSession(pooled, model, configDir);
    }
    /**
     * 创建新会话
     */
    async createSession(pooled, model, configDir) {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('Session creation timeout'));
            }, this.connectTimeout);
            let sessionId = null;
            let currentModel = model;
            const handleMessage = (data) => {
                const dataStr = data.toString();
                if (!dataStr.startsWith('{'))
                    return;
                try {
                    const message = JSON.parse(dataStr);
                    if (message.error) {
                        pooled.ws.off('message', handleMessage);
                        clearTimeout(timeout);
                        reject(new Error(message.error.message || 'Session creation failed'));
                        return;
                    }
                    if (message.id === 3) {
                        // session/new 响应
                        const result = message.result;
                        if (result?.sessionId) {
                            sessionId = result.sessionId;
                            // 设置 mode
                            this.sendMessage(pooled.ws, {
                                jsonrpc: '2.0',
                                id: 4,
                                method: 'session/set_mode',
                                params: { sessionId, modeId: 'default' },
                            });
                        }
                    }
                    else if (message.id === 4) {
                        // set_mode 响应，设置模型
                        const modelId = this.mapModelId(currentModel);
                        this.sendMessage(pooled.ws, {
                            jsonrpc: '2.0',
                            id: 5,
                            method: 'session/set_model',
                            params: { sessionId, modelId },
                        });
                    }
                    else if (message.id === 5) {
                        // set_model 响应
                        if (message.error) {
                            // 尝试原始模型名称
                            this.sendMessage(pooled.ws, {
                                jsonrpc: '2.0',
                                id: 6,
                                method: 'session/set_model',
                                params: { sessionId, modelId: currentModel },
                            });
                        }
                        else {
                            // 设置 think
                            this.sendMessage(pooled.ws, {
                                jsonrpc: '2.0',
                                id: 7,
                                method: 'session/set_think',
                                params: { sessionId, thinkEnabled: false },
                            });
                        }
                    }
                    else if (message.id === 6) {
                        // set_model 重试响应
                        this.sendMessage(pooled.ws, {
                            jsonrpc: '2.0',
                            id: 7,
                            method: 'session/set_think',
                            params: { sessionId, thinkEnabled: false },
                        });
                    }
                    else if (message.id === 7) {
                        // set_think 响应，会话就绪
                        pooled.ws.off('message', handleMessage);
                        clearTimeout(timeout);
                        // 保存会话状态
                        pooled.sessions.set(sessionId, {
                            sessionId: sessionId,
                            model: currentModel,
                            lastUsed: Date.now(),
                            inUse: true,
                        });
                        pooled.currentModel = currentModel;
                        resolve(sessionId);
                    }
                }
                catch {
                    // ignore parse errors
                }
            };
            pooled.ws.on('message', handleMessage);
            // 创建会话
            this.sendMessage(pooled.ws, {
                jsonrpc: '2.0',
                id: 3,
                method: 'session/new',
                params: {
                    cwd: process.cwd(),
                    mcpServers: [],
                    settings: { model: currentModel }
                },
            });
        });
    }
    /**
     * 发送 prompt 请求
     */
    async sendPrompt(instanceId, port, prompt, model, callbacks, configDir) {
        const pooled = await this.getConnection(instanceId, port, configDir);
        const sessionId = await this.getOrCreateSession(pooled, model, configDir);
        return new Promise((resolve, reject) => {
            let isCompleted = false;
            const checkComplete = () => {
                if (!isCompleted) {
                    isCompleted = true;
                    const session = pooled.sessions.get(sessionId);
                    if (session) {
                        session.inUse = false;
                        session.lastUsed = Date.now();
                    }
                    callbacks.onComplete();
                }
            };
            const timeout = setTimeout(() => {
                if (!isCompleted) {
                    pooled.ws.off('message', handleMessage);
                    callbacks.onError('Request timeout');
                    checkComplete();
                }
            }, this.requestTimeout);
            const handleMessage = (data) => {
                const dataStr = data.toString();
                // 处理非 JSON 消息
                if (!dataStr.startsWith('{')) {
                    this.log('debug', `[ACP] Non-JSON: ${dataStr.substring(0, 100)}`);
                    return;
                }
                try {
                    const message = JSON.parse(dataStr);
                    // 响应
                    if (message.id !== undefined && !message.method) {
                        if (message.error) {
                            pooled.ws.off('message', handleMessage);
                            clearTimeout(timeout);
                            callbacks.onError(message.error.message || 'Request failed');
                            checkComplete();
                            return;
                        }
                        if (message.id === 8) {
                            // prompt 响应
                            pooled.ws.off('message', handleMessage);
                            clearTimeout(timeout);
                            checkComplete();
                            resolve();
                        }
                    }
                    // 通知消息
                    if (message.method && message.id === undefined) {
                        if (message.method === 'session/update') {
                            this.handleSessionUpdate(message.params, callbacks);
                        }
                    }
                }
                catch {
                    // ignore parse errors
                }
            };
            pooled.ws.on('message', handleMessage);
            // 发送 prompt
            this.sendMessage(pooled.ws, {
                jsonrpc: '2.0',
                id: 8,
                method: 'session/prompt',
                params: {
                    sessionId,
                    prompt: [{ type: 'text', text: prompt }],
                },
            });
        });
    }
    /**
     * 发送消息
     */
    sendMessage(ws, msg) {
        if (ws.readyState === ws_1.default.OPEN) {
            ws.send(JSON.stringify(msg));
        }
    }
    /**
     * 处理会话更新
     */
    handleSessionUpdate(params, callbacks) {
        const update = params;
        const inner = (update.update || update);
        const sessionUpdate = inner.sessionUpdate;
        const content = inner.content;
        const usageMetadata = inner.usageMetadata;
        switch (sessionUpdate) {
            case 'agent_message_chunk': {
                if (content?.type === 'text' && content.text) {
                    callbacks.onText(content.text);
                }
                break;
            }
            case 'agent_thought_chunk': {
                if (content?.type === 'text' && content.text && callbacks.onThinking) {
                    callbacks.onThinking(content.text);
                }
                break;
            }
            case 'completed':
            case 'idle': {
                if (usageMetadata && callbacks.onUsage) {
                    callbacks.onUsage({
                        promptTokens: usageMetadata.promptTokenCount,
                        completionTokens: usageMetadata.candidatesTokenCount,
                        totalTokens: usageMetadata.totalTokenCount,
                    });
                }
                break;
            }
        }
    }
    mapModelId(model) {
        return this.MODEL_ID_MAP[model] || model;
    }
    /**
     * 启动清理定时器
     */
    startCleanup() {
        this.cleanupInterval = setInterval(() => {
            this.cleanup();
        }, 30000);
    }
    /**
     * 清理空闲连接和会话
     */
    cleanup() {
        const now = Date.now();
        for (const [instanceId, pooled] of this.connections) {
            // 清理过期会话
            for (const [sessionId, state] of pooled.sessions) {
                if (!state.inUse && now - state.lastUsed > this.sessionIdleTimeout) {
                    pooled.sessions.delete(sessionId);
                    this.log('debug', `[Pool] Cleaned up idle session ${sessionId}`);
                }
            }
            // 清理空闲连接
            if (pooled.sessions.size === 0 && now - pooled.lastUsed > this.idleTimeout) {
                if (this.connections.size > this.maxIdleConnections) {
                    pooled.ws.close();
                    this.connections.delete(instanceId);
                    this.log('info', `[Pool] Cleaned up idle connection for ${instanceId}`);
                }
            }
        }
    }
    /**
     * 关闭连接池
     */
    close() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }
        for (const pooled of this.connections.values()) {
            pooled.ws.close();
        }
        this.connections.clear();
        this.log('info', '[Pool] Connection pool closed');
    }
    /**
     * 获取连接池状态
     */
    getStats() {
        let totalSessions = 0;
        let activeSessions = 0;
        for (const pooled of this.connections.values()) {
            totalSessions += pooled.sessions.size;
            for (const state of pooled.sessions.values()) {
                if (state.inUse)
                    activeSessions++;
            }
        }
        return {
            connections: this.connections.size,
            totalSessions,
            activeSessions,
        };
    }
}
exports.SessionPool = SessionPool;
//# sourceMappingURL=sessionPool.js.map