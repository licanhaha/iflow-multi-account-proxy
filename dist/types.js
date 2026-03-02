"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultServerConfig = void 0;
/**
 * 默认服务配置
 */
exports.defaultServerConfig = {
    port: parseInt(process.env.PORT || '3000', 10),
    loadBalanceStrategy: process.env.LB_STRATEGY || 'least-connections',
    basePort: parseInt(process.env.BASE_PORT || '8091', 10),
    maxInstances: parseInt(process.env.MAX_INSTANCES || '10', 10),
    instanceIdleTimeout: parseInt(process.env.INSTANCE_IDLE_TIMEOUT || '300', 10),
    requestTimeout: parseInt(process.env.REQUEST_TIMEOUT || '120000', 10),
    heartbeatInterval: 30,
    databasePath: process.env.DATABASE_PATH || './data',
    logLevel: process.env.LOG_LEVEL || 'info',
};
//# sourceMappingURL=types.js.map