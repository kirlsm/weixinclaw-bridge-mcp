export type AccountState = {
    id: string;
    token: string;
    baseUrl: string;
};
export type SessionState = {
    id: string;
    userId: string;
    contextToken?: string;
    lastMessageAt: number;
};
export type BridgeState = {
    version: 1;
    account?: AccountState;
    syncBuf: string;
    sessions: Record<string, SessionState>;
    defaultSessionId?: string;
    messageKey?: string;
    mcpToken?: string;
};
export type StateProtector = {
    protect(plainText: string): Promise<string>;
    unprotect(cipherText: string): Promise<string>;
};
type StoreOptions = {
    statePath: string;
    protector: StateProtector;
    readText: (filePath: string) => Promise<string | undefined>;
    writeText: (filePath: string, value: string) => Promise<void>;
    deleteFile: (filePath: string) => Promise<void>;
};
export declare function emptyState(): BridgeState;
export declare function ensureMessageKey(state: BridgeState): {
    state: BridgeState;
    key: Buffer;
};
export declare function ensureMcpToken(state: BridgeState): {
    state: BridgeState;
    token: string;
};
export declare class SecureStateStore {
    private readonly options;
    constructor(options: StoreOptions);
    load(): Promise<BridgeState>;
    save(state: BridgeState): Promise<void>;
    clear(): Promise<void>;
}
export declare function createMemoryProtector(): StateProtector;
export declare function createDpapiProtector(): StateProtector;
export declare function defaultStatePath(): string;
export declare function createDefaultStateStore(): SecureStateStore;
export {};
