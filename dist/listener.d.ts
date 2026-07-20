import type { GetUpdatesResponse } from "./protocol.js";
import type { ApiResponse } from "./protocol.js";
import type { BridgeState, SecureStateStore } from "./secure-state.js";
export declare function applyUpdates(original: BridgeState, response: GetUpdatesResponse): {
    state: BridgeState;
    sessionIds: string[];
};
type ListenerStore = Pick<SecureStateStore, "load" | "save">;
type ListenerClient = {
    post(endpoint: string, body: unknown, timeoutMs?: number): Promise<ApiResponse>;
};
export declare function listenOnceWithClient(store: ListenerStore, client: ListenerClient): Promise<string[]>;
export declare function listenOnce(store: SecureStateStore): Promise<string[]>;
export declare function listenContinuously(store: SecureStateStore, signal: AbortSignal, onSessions?: (sessionIds: string[]) => void): Promise<void>;
export {};
