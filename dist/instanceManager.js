"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InstanceManager = void 0;
const child_process_1 = require("child_process");
const net = __importStar(require("net"));
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const ws_1 = __importDefault(require("ws"));
/**
 * iFlow CLI 实例管理器
 */
class InstanceManager {
    constructor(basePort, requestTimeout, logFn) {
        this.basePort = basePort;
        this.requestTimeout = requestTimeout;
        this.instances = new Map();
        this.processes = new Map();
        this.wsConnections = new Map();
        this.nextPort = basePort;
        this.log = logFn || (() => { });
    }
    /**
     * 查找 iFlow CLI 可执行文件
     */
    findIFlowCli() {
        if (os.platform() === 'win32') {
            try {
                // 尝试使用 where 命令查找
                const result = require('child_process').execSync('where iflow', { encoding: 'utf-8' });
                if (result) {
                    return { command: 'iflow', args: [] };
                }
            }
            catch {
                // 继续尝试其他方式
            }
            // 尝试 npm 全局路径
            try {
                const npmRoot = require('child_process').execSync('npm root -g', { encoding: 'utf-8' }).trim();
                const entryPath = path.join(npmRoot, '@iflow-ai', 'iflow-cli', 'bundle', 'entry.js');
                if (fs.existsSync(entryPath)) {
                    return {
                        command: process.execPath,
                        args: [entryPath],
                    };
                }
            }
            catch {
                // ignore
            }
        }
        // Linux/Mac
        try {
            const npmRoot = require('child_process').execSync('npm root -g', { encoding: 'utf-8' }).trim();
            const entryPath = path.join(npmRoot, '@iflow-ai', 'iflow-cli', 'bundle', 'entry.js');
            if (fs.existsSync(entryPath)) {
                return {
                    command: process.execPath,
                    args: [entryPath],
                };
            }
        }
        catch {
            // ignore
        }
        return { command: 'iflow', args: [] };
    }
    /**
     * 检查端口是否可用
     */
    async isPortAvailable(port) {
        return new Promise((resolve) => {
            const server = net.createServer();
            server.once('error', () => resolve(false));
            server.once('listening', () => {
                server.close();
                resolve(true);
            });
            server.listen(port);
        });
    }
    /**
     * 获取下一个可用端口
     */
    async getNextAvailablePort() {
        const maxAttempts = 100;
        for (let i = 0; i < maxAttempts; i++) {
            const port = this.nextPort++;
            if (await this.isPortAvailable(port)) {
                return port;
            }
        }
        throw new Error('No available port found');
    }
    /**
     * 启动 iFlow CLI 实例
     */
    async startInstance(account) {
        const instanceId = `inst_${account.id}_${Date.now()}`;
        const port = await this.getNextAvailablePort();
        const cliInfo = this.findIFlowCli();
        if (!cliInfo) {
            throw new Error('iFlow CLI not found. Please install it first: npm install -g @iflow-ai/iflow-cli');
        }
        // 创建实例配置目录
        const configDir = path.join(os.tmpdir(), 'iflow-multi-proxy', instanceId);
        if (!fs.existsSync(configDir)) {
            fs.mkdirSync(configDir, { recursive: true });
        }
        // 创建 .iflow 目录和 settings.json
        const iflowDir = path.join(configDir, '.iflow');
        if (!fs.existsSync(iflowDir)) {
            fs.mkdirSync(iflowDir, { recursive: true });
        }
        // 创建 settings.json，包含账号级别的模型配置
        const settings = {
            selectedAuthType: 'openai-compatible',
            apiKey: account.token,
            baseUrl: account.baseUrl,
        };
        // 如果账号配置了默认模型，写入 settings
        if (account.defaultModel) {
            settings.modelName = account.defaultModel;
        }
        fs.writeFileSync(path.join(iflowDir, 'settings.json'), JSON.stringify(settings, null, 2));
        // 设置环境变量
        const env = {
            ...process.env,
            HOME: configDir,
            USERPROFILE: configDir, // Windows
        };
        const allArgs = [...cliInfo.args, '--experimental-acp', '--port', String(port)];
        const useShell = os.platform() === 'win32' && cliInfo.command === 'iflow';
        this.log('info', `Starting iFlow CLI for account ${account.name} on port ${port}`);
        const proc = (0, child_process_1.spawn)(cliInfo.command, allArgs, {
            stdio: ['ignore', 'pipe', 'pipe'],
            detached: false,
            windowsHide: true,
            shell: useShell,
            env,
            cwd: configDir,
        });
        const status = {
            instanceId,
            accountId: account.id,
            port,
            pid: proc.pid,
            status: 'starting',
            wsConnected: false,
            currentRequests: 0,
            maxConcurrency: 5, // 使用连接池后可支持更高并发
            startedAt: new Date().toISOString(),
            configDir,
        };
        this.instances.set(instanceId, status);
        this.processes.set(instanceId, proc);
        proc.stdout?.on('data', (data) => {
            const msg = data.toString().trim();
            if (msg) {
                this.log('debug', `[iFlow:${port}] ${msg}`);
            }
        });
        proc.stderr?.on('data', (data) => {
            const msg = data.toString().trim();
            if (msg) {
                this.log('warn', `[iFlow:${port}] ${msg}`);
            }
        });
        proc.on('error', (err) => {
            this.log('error', `[iFlow:${port}] Process error:`, err.message);
            status.status = 'error';
            status.errorMessage = err.message;
        });
        proc.on('exit', (code, signal) => {
            this.log('info', `[iFlow:${port}] Exited with code ${code}, signal ${signal}`);
            status.status = 'stopped';
            status.wsConnected = false;
            this.wsConnections.delete(instanceId);
        });
        // 等待 WebSocket 就绪
        try {
            await this.waitForReady(instanceId, port, 30000);
            status.status = 'running';
            status.wsConnected = true;
        }
        catch (error) {
            status.status = 'error';
            status.errorMessage = error instanceof Error ? error.message : String(error);
            throw error;
        }
        return status;
    }
    /**
     * 等待实例就绪
     */
    async waitForReady(instanceId, port, timeout) {
        const startTime = Date.now();
        while (Date.now() - startTime < timeout) {
            try {
                const ws = new ws_1.default(`ws://localhost:${port}/acp`);
                await new Promise((resolve, reject) => {
                    ws.on('open', () => {
                        this.wsConnections.set(instanceId, ws);
                        ws.close();
                        resolve();
                    });
                    ws.on('error', () => {
                        reject();
                    });
                });
                this.log('info', `[iFlow:${port}] Instance is ready`);
                return;
            }
            catch {
                await new Promise(r => setTimeout(r, 500));
            }
        }
        throw new Error(`Instance failed to start within ${timeout}ms`);
    }
    /**
     * 获取实例的 WebSocket 连接
     */
    async getConnection(instanceId) {
        const status = this.instances.get(instanceId);
        if (!status) {
            throw new Error(`Instance ${instanceId} not found`);
        }
        let ws = this.wsConnections.get(instanceId);
        if (!ws || ws.readyState !== ws_1.default.OPEN) {
            ws = new ws_1.default(`ws://localhost:${status.port}/acp`);
            await new Promise((resolve, reject) => {
                ws.on('open', resolve);
                ws.on('error', reject);
            });
            this.wsConnections.set(instanceId, ws);
        }
        return ws;
    }
    /**
     * 停止实例
     */
    async stopInstance(instanceId) {
        const status = this.instances.get(instanceId);
        const proc = this.processes.get(instanceId);
        if (status) {
            status.status = 'stopping';
        }
        // 关闭 WebSocket 连接
        const ws = this.wsConnections.get(instanceId);
        if (ws) {
            ws.close();
            this.wsConnections.delete(instanceId);
        }
        // 终止进程
        if (proc) {
            proc.kill();
            this.processes.delete(instanceId);
        }
        if (status) {
            status.status = 'stopped';
            status.wsConnected = false;
        }
        this.log('info', `Stopped instance ${instanceId}`);
    }
    /**
     * 获取实例状态
     */
    getInstance(instanceId) {
        return this.instances.get(instanceId);
    }
    /**
     * 获取所有实例
     */
    getAllInstances() {
        return Array.from(this.instances.values());
    }
    /**
     * 获取账户的所有实例
     */
    getInstancesByAccount(accountId) {
        return Array.from(this.instances.values()).filter(i => i.accountId === accountId);
    }
    /**
     * 获取可用实例（运行中且未达到最大并发）
     */
    getAvailableInstances() {
        return Array.from(this.instances.values()).filter(i => i.status === 'running' && i.wsConnected && i.currentRequests < i.maxConcurrency);
    }
    /**
     * 增加请求计数
     */
    incrementRequests(instanceId) {
        const status = this.instances.get(instanceId);
        if (status) {
            status.currentRequests++;
        }
    }
    /**
     * 减少请求计数
     */
    decrementRequests(instanceId) {
        const status = this.instances.get(instanceId);
        if (status && status.currentRequests > 0) {
            status.currentRequests--;
        }
    }
    /**
     * 停止所有实例
     */
    async stopAll() {
        const stopPromises = Array.from(this.instances.keys()).map(id => this.stopInstance(id));
        await Promise.all(stopPromises);
    }
    /**
     * 获取运行中的实例数量
     */
    getRunningCount() {
        return Array.from(this.instances.values()).filter(i => i.status === 'running').length;
    }
    /**
     * 获取总请求数
     */
    getTotalRequests() {
        return Array.from(this.instances.values()).reduce((sum, i) => sum + i.currentRequests, 0);
    }
}
exports.InstanceManager = InstanceManager;
//# sourceMappingURL=instanceManager.js.map