"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createMainRouter = createMainRouter;
exports.createAdminRouter = createAdminRouter;
const express_1 = __importDefault(require("express"));
const uuid_1 = require("uuid");
const models_1 = require("./models");
/**
 * 创建主路由
 */
function createMainRouter(config, accountStore, instanceManager, loadBalancer) {
    const router = express_1.default.Router();
    // ==================== API 路由 ====================
    /**
     * GET /v1/models - 列出可用模型
     */
    router.get('/v1/models', (req, res) => {
        res.json({
            object: 'list',
            data: (0, models_1.getAvailableModels)(),
        });
    });
    /**
     * POST /v1/chat/completions - 聊天完成
     */
    router.post('/v1/chat/completions', async (req, res) => {
        try {
            const rawBody = req.body;
            let request;
            // 支持简化输入：直接传字符串或字符串数组
            if (typeof rawBody.messages === 'string') {
                request = {
                    messages: [{ role: 'user', content: rawBody.messages }],
                    model: rawBody.model,
                    stream: rawBody.stream,
                };
            }
            else if (Array.isArray(rawBody.messages) &&
                rawBody.messages.length > 0 &&
                typeof rawBody.messages[0] === 'string') {
                request = {
                    messages: rawBody.messages.map((msg) => ({
                        role: 'user',
                        content: msg
                    })),
                    model: rawBody.model,
                    stream: rawBody.stream,
                };
            }
            else if (rawBody.prompt && !rawBody.messages) {
                // 支持 prompt 字段作为简写
                request = {
                    messages: [{ role: 'user', content: rawBody.prompt }],
                    model: rawBody.model,
                    stream: rawBody.stream,
                };
            }
            else {
                request = rawBody;
            }
            // 验证请求
            if (!request.messages || request.messages.length === 0) {
                res.status(400).json({
                    error: { message: 'messages or prompt is required', type: 'invalid_request_error' }
                });
                return;
            }
            // 选择实例
            const selected = await loadBalancer.selectInstance();
            if (!selected) {
                res.status(503).json({
                    error: { message: 'No available instances', type: 'server_error' }
                });
                return;
            }
            const { instance, account } = selected;
            // 解析模型：如果请求指定了模型则使用，否则使用账号默认模型
            let model;
            if (request.model) {
                model = (0, models_1.resolveModel)(request.model);
            }
            else if (account.defaultModel) {
                model = account.defaultModel;
            }
            else {
                model = (0, models_1.resolveModel)(undefined);
            }
            const completionId = `chatcmpl-${(0, uuid_1.v4)().replace(/-/g, '')}`;
            const created = Math.floor(Date.now() / 1000);
            // 构建提示词
            const prompt = buildPrompt(request.messages);
            // 更新账户使用统计
            accountStore.incrementUsage(account.id);
            // 流式响应
            if (request.stream) {
                res.setHeader('Content-Type', 'text/event-stream');
                res.setHeader('Cache-Control', 'no-cache');
                res.setHeader('Connection', 'keep-alive');
                let fullContent = '';
                let usage = {};
                let ended = false;
                const callbacks = {
                    onText: (text) => {
                        fullContent += text;
                        const chunk = {
                            id: completionId,
                            object: 'chat.completion.chunk',
                            created,
                            model,
                            choices: [{
                                    index: 0,
                                    delta: { content: text },
                                    finish_reason: null,
                                }],
                        };
                        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
                    },
                    onThinking: (thinking) => {
                        const chunk = {
                            id: completionId,
                            object: 'chat.completion.chunk',
                            created,
                            model,
                            choices: [{
                                    index: 0,
                                    delta: { content: `[思考] ${thinking}` },
                                    finish_reason: null,
                                }],
                        };
                        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
                    },
                    onUsage: (u) => { usage = u; },
                    onComplete: () => {
                        if (ended)
                            return;
                        ended = true;
                        const finalChunk = {
                            id: completionId,
                            object: 'chat.completion.chunk',
                            created,
                            model,
                            choices: [{
                                    index: 0,
                                    delta: {},
                                    finish_reason: 'stop',
                                }],
                        };
                        res.write(`data: ${JSON.stringify(finalChunk)}\n\n`);
                        res.write('data: [DONE]\n\n');
                        res.end();
                    },
                    onError: (error) => {
                        if (ended)
                            return;
                        ended = true;
                        const errorChunk = {
                            id: completionId,
                            object: 'chat.completion.chunk',
                            created,
                            model,
                            choices: [{
                                    index: 0,
                                    delta: { content: `\n[错误: ${error}]` },
                                    finish_reason: 'stop',
                                }],
                        };
                        res.write(`data: ${JSON.stringify(errorChunk)}\n\n`);
                        res.write('data: [DONE]\n\n');
                        res.end();
                    },
                };
                await loadBalancer.sendRequest(instance.instanceId, prompt, model, callbacks);
            }
            else {
                // 非流式响应
                let fullContent = '';
                let usage = {};
                let responded = false; // 防止重复响应
                const callbacks = {
                    onText: (text) => { fullContent += text; },
                    onUsage: (u) => { usage = u; },
                    onComplete: () => {
                        if (responded)
                            return;
                        responded = true;
                        const response = {
                            id: completionId,
                            object: 'chat.completion',
                            created,
                            model,
                            choices: [{
                                    index: 0,
                                    message: { role: 'assistant', content: fullContent },
                                    finish_reason: 'stop',
                                }],
                            usage: usage.totalTokens ? {
                                prompt_tokens: usage.promptTokens || 0,
                                completion_tokens: usage.completionTokens || 0,
                                total_tokens: usage.totalTokens || 0,
                            } : undefined,
                        };
                        res.json(response);
                    },
                    onError: (error) => {
                        if (responded)
                            return;
                        responded = true;
                        res.status(500).json({
                            error: { message: error, type: 'server_error' }
                        });
                    },
                };
                await loadBalancer.sendRequest(instance.instanceId, prompt, model, callbacks);
            }
        }
        catch (error) {
            console.error('Error handling chat completion:', error);
            res.status(500).json({
                error: { message: error instanceof Error ? error.message : 'Unknown error', type: 'server_error' }
            });
        }
    });
    return router;
}
/**
 * 创建管理 API 路由
 */
function createAdminRouter(config, accountStore, instanceManager) {
    const router = express_1.default.Router();
    // 简单的管理界面密码验证
    router.use((req, res, next) => {
        if (config.adminPassword) {
            const authHeader = req.headers.authorization;
            if (!authHeader || authHeader !== `Bearer ${config.adminPassword}`) {
                res.status(401).json({ error: 'Unauthorized' });
                return;
            }
        }
        next();
    });
    // ==================== 账户管理 ====================
    /**
     * GET /admin/accounts - 获取所有账户
     */
    router.get('/admin/accounts', (req, res) => {
        const accounts = accountStore.getAccounts();
        // 隐藏敏感信息
        res.json(accounts.map((a) => ({
            ...a,
            token: a.token ? `${a.token.substring(0, 8)}...` : undefined,
        })));
    });
    /**
     * POST /admin/accounts - 添加账户
     */
    router.post('/admin/accounts', (req, res) => {
        try {
            const { name, token, baseUrl, enabled, description, defaultModel } = req.body;
            if (!name || !token) {
                res.status(400).json({ error: 'name and token are required' });
                return;
            }
            const account = {
                id: `acc_${(0, uuid_1.v4)().replace(/-/g, '')}`,
                name,
                token,
                baseUrl: baseUrl || 'https://apis.iflow.cn/v1',
                enabled: enabled !== false,
                description,
                defaultModel,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                usageCount: 0,
            };
            accountStore.addAccount(account);
            res.status(201).json({
                ...account,
                token: account.token ? `${account.token.substring(0, 8)}...` : undefined,
            });
        }
        catch (error) {
            res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
        }
    });
    /**
     * PUT /admin/accounts/:id - 更新账户
     */
    router.put('/admin/accounts/:id', (req, res) => {
        const { id } = req.params;
        const updates = req.body;
        const account = accountStore.updateAccount(id, updates);
        if (!account) {
            res.status(404).json({ error: 'Account not found' });
            return;
        }
        res.json({
            ...account,
            token: account.token ? `${account.token.substring(0, 8)}...` : undefined,
        });
    });
    /**
     * DELETE /admin/accounts/:id - 删除账户
     */
    router.delete('/admin/accounts/:id', async (req, res) => {
        const { id } = req.params;
        // 停止该账户的所有实例
        const instances = instanceManager.getInstancesByAccount(id);
        for (const inst of instances) {
            await instanceManager.stopInstance(inst.instanceId);
        }
        const deleted = accountStore.deleteAccount(id);
        if (!deleted) {
            res.status(404).json({ error: 'Account not found' });
            return;
        }
        res.json({ success: true });
    });
    // ==================== 实例管理 ====================
    /**
     * GET /admin/instances - 获取所有实例
     */
    router.get('/admin/instances', (req, res) => {
        const instances = instanceManager.getAllInstances();
        res.json(instances);
    });
    /**
     * POST /admin/instances/start - 启动实例
     */
    router.post('/admin/instances/start', async (req, res) => {
        try {
            const { accountId } = req.body;
            if (!accountId) {
                res.status(400).json({ error: 'accountId is required' });
                return;
            }
            const account = accountStore.getAccount(accountId);
            if (!account) {
                res.status(404).json({ error: 'Account not found' });
                return;
            }
            const instance = await instanceManager.startInstance(account);
            res.status(201).json(instance);
        }
        catch (error) {
            res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
        }
    });
    /**
     * POST /admin/instances/:id/stop - 停止实例
     */
    router.post('/admin/instances/:id/stop', async (req, res) => {
        const { id } = req.params;
        try {
            await instanceManager.stopInstance(id);
            res.json({ success: true });
        }
        catch (error) {
            res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
        }
    });
    // ==================== 统计信息 ====================
    /**
     * GET /admin/stats - 获取统计信息
     */
    router.get('/admin/stats', (req, res) => {
        const accounts = accountStore.getAccounts();
        const instances = instanceManager.getAllInstances();
        res.json({
            totalAccounts: accounts.length,
            enabledAccounts: accounts.filter((a) => a.enabled).length,
            runningInstances: instanceManager.getRunningCount(),
            totalRequests: instanceManager.getTotalRequests(),
            accounts: accounts.map((a) => ({
                id: a.id,
                name: a.name,
                enabled: a.enabled,
                usageCount: a.usageCount,
                lastUsedAt: a.lastUsedAt,
                instances: instances.filter(i => i.accountId === a.id).length,
            })),
        });
    });
    // ==================== 配置管理 ====================
    /**
     * GET /admin/config - 获取配置
     */
    router.get('/admin/config', (req, res) => {
        res.json({
            port: config.port,
            loadBalanceStrategy: config.loadBalanceStrategy,
            basePort: config.basePort,
            maxInstances: config.maxInstances,
            instanceIdleTimeout: config.instanceIdleTimeout,
            requestTimeout: config.requestTimeout,
            heartbeatInterval: config.heartbeatInterval,
            logLevel: config.logLevel,
        });
    });
    return router;
}
/**
 * 构建提示词
 */
function buildPrompt(messages) {
    if (!messages || !Array.isArray(messages)) {
        return '';
    }
    const parts = [];
    for (const message of messages) {
        if (!message || !message.content)
            continue;
        let content;
        if (typeof message.content === 'string') {
            content = message.content;
        }
        else if (Array.isArray(message.content)) {
            content = message.content.map(c => c.text || '').join('\n');
        }
        else {
            content = String(message.content);
        }
        switch (message.role) {
            case 'system':
                parts.push(`[系统指令]\n${content}\n[/系统指令]`);
                break;
            case 'user':
                parts.push(`[用户]\n${content}`);
                break;
            case 'assistant':
                parts.push(`[助手]\n${content}`);
                break;
        }
    }
    return parts.join('\n\n');
}
//# sourceMappingURL=routes.js.map