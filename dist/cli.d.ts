#!/usr/bin/env node
import { type AccountState, type BridgeState } from "./secure-state.js";
export type StateStoreLike = {
    load(): Promise<BridgeState>;
    save(state: BridgeState): Promise<void>;
    clear(): Promise<void>;
};
export type CliDependencies = {
    store: StateStoreLike;
    login(): Promise<AccountState>;
    listenOnce(store: StateStoreLike): Promise<string[]>;
    listenContinuously(store: StateStoreLike, signal: AbortSignal): Promise<void>;
    sendText(store: StateStoreLike, text: string, sessionId?: string): Promise<{
        messageId: string;
        sessionId: string;
    }>;
    getMcpToken(): Promise<string>;
};
type CliResult = Record<string, unknown> & {
    ok: true;
};
export declare function runCli(args: string[], dependencies?: CliDependencies): Promise<CliResult>;
export {};
