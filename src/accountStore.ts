import * as fs from 'fs';
import * as path from 'path';
import { Account, Instance } from './types';

/**
 * 简单的 JSON 文件存储
 */
export class AccountStore {
  private dataPath: string;
  private accounts: Map<string, Account> = new Map();
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor(dataPath: string = './data') {
    this.dataPath = dataPath;
    this.ensureDataDir();
    this.load();
  }

  private ensureDataDir(): void {
    if (!fs.existsSync(this.dataPath)) {
      fs.mkdirSync(this.dataPath, { recursive: true });
    }
  }

  private getAccountsFile(): string {
    return path.join(this.dataPath, 'accounts.json');
  }

  private load(): void {
    const file = this.getAccountsFile();
    if (fs.existsSync(file)) {
      try {
        const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
        if (Array.isArray(data)) {
          this.accounts = new Map(data.map((a: Account) => [a.id, a]));
        }
      } catch (e) {
        console.error('Failed to load accounts:', e);
      }
    }
  }

  private save(): void {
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
  getAccounts(): Account[] {
    return Array.from(this.accounts.values());
  }

  getAccount(id: string): Account | undefined {
    return this.accounts.get(id);
  }

  addAccount(account: Account): void {
    this.accounts.set(account.id, account);
    this.save();
  }

  updateAccount(id: string, updates: Partial<Account>): Account | undefined {
    const account = this.accounts.get(id);
    if (account) {
      Object.assign(account, updates, { updatedAt: new Date().toISOString() });
      this.accounts.set(id, account);
      this.save();
      return account;
    }
    return undefined;
  }

  deleteAccount(id: string): boolean {
    const result = this.accounts.delete(id);
    if (result) {
      this.save();
    }
    return result;
  }

  getEnabledAccounts(): Account[] {
    return this.getAccounts().filter(a => a.enabled);
  }

  // 使用统计
  incrementUsage(id: string): void {
    const account = this.accounts.get(id);
    if (account) {
      account.usageCount = (account.usageCount || 0) + 1;
      account.lastUsedAt = new Date().toISOString();
      this.save();
    }
  }
}

// 单例
let store: AccountStore | null = null;

export function getStore(dataPath?: string): AccountStore {
  if (!store) {
    store = new AccountStore(dataPath);
  }
  return store;
}