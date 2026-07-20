import { WeixinRuntime } from "./runtime/weixin-runtime.js";
import { type BridgeState } from "./secure-state.js";
import { MessageRepository } from "./storage/message-repository.js";
type ServiceStore = {
    load(): Promise<BridgeState>;
    save(state: BridgeState): Promise<void>;
};
type ServiceClient = {
    post(endpoint: string, body: unknown, timeoutMs?: number): Promise<{
        ret?: number;
        upload_full_url?: string;
        upload_param?: string;
    }>;
};
export declare function createBridgeService(options: {
    store: ServiceStore;
    databasePath: string;
    webRoot: string;
    port: number;
    autoSync: boolean;
    client?: ServiceClient;
    mediaDirectory?: string;
}): Promise<{
    runtime: WeixinRuntime;
    repository: MessageRepository;
    mcpToken: string;
    start(): Promise<{
        host: string;
        port: number;
    }>;
    stop(): Promise<void>;
}>;
export {};
