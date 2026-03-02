import { Account } from './types';
/**
 * 简单的 JSON 文件存储
 */
export declare class AccountStore {
    private dataPath;
    private accounts;
    private saveTimeout;
    constructor(dataPath?: string);
    private ensureDataDir;
    private getAccountsFile;
    private load;
    private save;
    getAccounts(): Account[];
    getAccount(id: string): Account | undefined;
    addAccount(account: Account): void;
    updateAccount(id: string, updates: Partial<Account>): Account | undefined;
    deleteAccount(id: string): boolean;
    getEnabledAccounts(): Account[];
    incrementUsage(id: string): void;
}
export declare function getStore(dataPath?: string): AccountStore;
//# sourceMappingURL=accountStore.d.ts.map