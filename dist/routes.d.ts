import express from 'express';
import { AccountStore } from './accountStore';
import { InstanceManager } from './instanceManager';
import { LoadBalancer } from './loadBalancer';
import { ServerConfig } from './types';
/**
 * 创建主路由
 */
export declare function createMainRouter(config: ServerConfig, accountStore: AccountStore, instanceManager: InstanceManager, loadBalancer: LoadBalancer): express.Router;
/**
 * 创建管理 API 路由
 */
export declare function createAdminRouter(config: ServerConfig, accountStore: AccountStore, instanceManager: InstanceManager): express.Router;
//# sourceMappingURL=routes.d.ts.map