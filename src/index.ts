import express, { Request, Response } from 'express';
import { ServerConfig, defaultServerConfig } from './types';
import { getStore } from './accountStore';
import { InstanceManager } from './instanceManager';
import { LoadBalancer } from './loadBalancer';
import { createMainRouter, createAdminRouter } from './routes';
import * as path from 'path';

/**
 * 日志函数
 */
function createLogger(level: string) {
  return (lvl: string, message: string, ...args: unknown[]) => {
    const levels = ['debug', 'info', 'warn', 'error'];
    const currentLevel = levels.indexOf(level);
    const msgLevel = levels.indexOf(lvl);
    
    if (msgLevel >= currentLevel) {
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] [${lvl.toUpperCase()}] ${message}`, ...args);
    }
  };
}

/**
 * 启动服务器
 */
async function main() {
  // 加载配置
  const config: ServerConfig = {
    ...defaultServerConfig,
    port: parseInt(process.env.PORT || String(defaultServerConfig.port), 10),
    loadBalanceStrategy: (process.env.LB_STRATEGY as ServerConfig['loadBalanceStrategy']) || defaultServerConfig.loadBalanceStrategy,
    basePort: parseInt(process.env.BASE_PORT || String(defaultServerConfig.basePort), 10),
    maxInstances: parseInt(process.env.MAX_INSTANCES || String(defaultServerConfig.maxInstances), 10),
    instanceIdleTimeout: parseInt(process.env.INSTANCE_IDLE_TIMEOUT || String(defaultServerConfig.instanceIdleTimeout), 10),
    requestTimeout: parseInt(process.env.REQUEST_TIMEOUT || String(defaultServerConfig.requestTimeout), 10),
    adminPassword: process.env.ADMIN_PASSWORD,
    databasePath: process.env.DATABASE_PATH || defaultServerConfig.databasePath,
    logLevel: (process.env.LOG_LEVEL as ServerConfig['logLevel']) || defaultServerConfig.logLevel,
  };

  const log = createLogger(config.logLevel);

  // 初始化组件
  const accountStore = getStore(config.databasePath);
  const instanceManager = new InstanceManager(config.basePort, config.requestTimeout, log);
  const loadBalancer = new LoadBalancer(instanceManager, accountStore, config.loadBalanceStrategy, log);

  // 创建 Express 应用
  const app = express();

  // 中间件
  app.use(express.json({ limit: '10mb' }));

  // CORS
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
      return;
    }
    next();
  });

  // 请求日志
  app.use((req, res, next) => {
    const startTime = Date.now();
    log('debug', `${req.method} ${req.path}`);
    res.on('finish', () => {
      const duration = Date.now() - startTime;
      log('debug', `${req.method} ${req.path} completed in ${duration}ms`);
    });
    next();
  });

  // 静态文件服务（管理界面）
  app.use('/admin', express.static(path.join(__dirname, 'public')));

  // API 路由
  app.use('/', createMainRouter(config, accountStore, instanceManager, loadBalancer));
  app.use('/', createAdminRouter(config, accountStore, instanceManager));

  // 健康检查
  app.get('/health', (req: Request, res: Response) => {
    const instances = instanceManager.getAllInstances();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      instances: instances.length,
      running: instances.filter(i => i.status === 'running').length,
    });
  });

  // 根路径
  app.get('/', (req: Request, res: Response) => {
    res.json({
      name: 'iFlow Multi-Account Proxy',
      version: '1.0.0',
      description: 'Multi-account proxy service for iFlow CLI with load balancing',
      features: [
        'Multi-account support',
        'Load balancing',
        'OpenAI-compatible API',
        'Web management interface',
      ],
      endpoints: {
        'GET /v1/models': 'List available models',
        'POST /v1/chat/completions': 'Chat completion',
        'GET /health': 'Health check',
        'GET /admin': 'Web management interface',
        'GET /admin/accounts': 'List accounts',
        'POST /admin/accounts': 'Add account',
        'GET /admin/instances': 'List instances',
        'GET /admin/stats': 'Get statistics',
      },
    });
  });

  // 错误处理
  app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
    log('error', 'Unhandled error:', err);
    res.status(500).json({
      error: { message: err.message || 'Internal server error', type: 'server_error' }
    });
  });

  // 定时清理空闲实例
  setInterval(() => {
    // instanceManager.cleanupIdleInstances(config.instanceIdleTimeout);
  }, 60000);

  // 优雅关闭
  const shutdown = async () => {
    log('info', 'Shutting down...');
    await instanceManager.stopAll();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // 启动服务
  app.listen(config.port, () => {
    console.log('========================================');
    console.log('  iFlow Multi-Account Proxy Server');
    console.log('========================================');
    console.log(`  Port: ${config.port}`);
    console.log(`  Load Balance Strategy: ${config.loadBalanceStrategy}`);
    console.log(`  Base Port: ${config.basePort}`);
    console.log(`  Max Instances: ${config.maxInstances}`);
    console.log(`  Log Level: ${config.logLevel}`);
    console.log('========================================');
    console.log('');
    console.log('Available endpoints:');
    console.log(`  GET  http://localhost:${config.port}/v1/models`);
    console.log(`  POST http://localhost:${config.port}/v1/chat/completions`);
    console.log(`  GET  http://localhost:${config.port}/health`);
    console.log(`  GET  http://localhost:${config.port}/admin (Web UI)`);
    console.log('');
    console.log('Admin API:');
    console.log(`  GET  http://localhost:${config.port}/admin/accounts`);
    console.log(`  POST http://localhost:${config.port}/admin/accounts`);
    console.log(`  GET  http://localhost:${config.port}/admin/instances`);
    console.log(`  GET  http://localhost:${config.port}/admin/stats`);
    console.log('');
  });
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});