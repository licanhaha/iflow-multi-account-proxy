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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccountStore = void 0;
exports.getStore = getStore;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
/**
 * 简单的 JSON 文件存储
 */
class AccountStore {
    constructor(dataPath = './data') {
        this.accounts = new Map();
        this.saveTimeout = null;
        this.dataPath = dataPath;
        this.ensureDataDir();
        this.load();
    }
    ensureDataDir() {
        if (!fs.existsSync(this.dataPath)) {
            fs.mkdirSync(this.dataPath, { recursive: true });
        }
    }
    getAccountsFile() {
        return path.join(this.dataPath, 'accounts.json');
    }
    load() {
        const file = this.getAccountsFile();
        if (fs.existsSync(file)) {
            try {
                const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
                if (Array.isArray(data)) {
                    this.accounts = new Map(data.map((a) => [a.id, a]));
                }
            }
            catch (e) {
                console.error('Failed to load accounts:', e);
            }
        }
    }
    save() {
        // 防抖保存
        if (this.saveTimeout) {
            clearTimeout(this.saveTimeout);
        }
        this.saveTimeout = setTimeout(() => {
            const file = this.getAccountsFile();
            const data = Array.from(this.accounts.values());
            fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
        }, 100);
    }
    // 账户操作
    getAccounts() {
        return Array.from(this.accounts.values());
    }
    getAccount(id) {
        return this.accounts.get(id);
    }
    addAccount(account) {
        this.accounts.set(account.id, account);
        this.save();
    }
    updateAccount(id, updates) {
        const account = this.accounts.get(id);
        if (account) {
            Object.assign(account, updates, { updatedAt: new Date().toISOString() });
            this.accounts.set(id, account);
            this.save();
            return account;
        }
        return undefined;
    }
    deleteAccount(id) {
        const result = this.accounts.delete(id);
        if (result) {
            this.save();
        }
        return result;
    }
    getEnabledAccounts() {
        return this.getAccounts().filter(a => a.enabled);
    }
    // 使用统计
    incrementUsage(id) {
        const account = this.accounts.get(id);
        if (account) {
            account.usageCount = (account.usageCount || 0) + 1;
            account.lastUsedAt = new Date().toISOString();
            this.save();
        }
    }
}
exports.AccountStore = AccountStore;
// 单例
let store = null;
function getStore(dataPath) {
    if (!store) {
        store = new AccountStore(dataPath);
    }
    return store;
}
//# sourceMappingURL=accountStore.js.map