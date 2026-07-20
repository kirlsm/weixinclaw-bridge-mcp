import type { MessageRecord } from "../storage/message-repository.js";
export type BridgeEvent = {
    type: "message";
    message: MessageRecord;
} | {
    type: "status";
    status: RuntimeStatus;
};
export type RuntimeStatus = {
    running: boolean;
    syncing: boolean;
    connection: "connected" | "reconnecting" | "login-required" | "stopped";
    lastSyncAt?: number;
    errorCode?: string;
};
export declare class EventBus {
    private readonly listeners;
    subscribe(listener: (event: BridgeEvent) => void): () => void;
    emit(event: BridgeEvent): void;
}
