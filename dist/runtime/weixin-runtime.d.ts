import type { AttachmentKind } from "../media/media-types.js";
import type { UploadedMedia } from "../media/weixin-cdn.js";
import type { ApiResponse } from "../protocol.js";
import type { BridgeState } from "../secure-state.js";
import type { MessageRecord, MessageRepository, MessageSource } from "../storage/message-repository.js";
import { EventBus, type RuntimeStatus } from "./event-bus.js";
type RuntimeStore = {
    load(): Promise<BridgeState>;
    save(state: BridgeState): Promise<void>;
};
type RuntimeClient = {
    post(endpoint: string, body: unknown, timeoutMs?: number): Promise<ApiResponse>;
};
type RuntimeCdn = {
    download(input: {
        fullUrl?: string;
        queryParam?: string;
        aesKey: string;
        maxBytes: number;
    }): Promise<Buffer>;
    upload(input: {
        content: Buffer;
        kind: AttachmentKind;
        toUserId: string;
    }): Promise<UploadedMedia>;
};
type RuntimeMediaStore = {
    save(content: Buffer, preferredName?: string): Promise<{
        fileName: string;
        sha256: string;
    }>;
    read(fileName: string): Promise<Buffer>;
};
export declare class WeixinRuntime {
    private readonly dependencies;
    private notifiedStart;
    private status;
    constructor(dependencies: {
        store: RuntimeStore;
        repository: MessageRepository;
        events: EventBus;
        client: RuntimeClient;
        cdn?: RuntimeCdn;
        mediaStore?: RuntimeMediaStore;
    });
    getStatus(): RuntimeStatus;
    syncNow(): Promise<string[]>;
    send(text: string, source: Exclude<MessageSource, "weixin">): Promise<MessageRecord>;
    sendMedia(input: {
        content: Buffer;
        fileName: string;
        mimeType: string;
        kind: AttachmentKind;
        caption: string;
        source: Exclude<MessageSource, "weixin">;
    }): Promise<MessageRecord>;
    stop(): Promise<void>;
    private setStatus;
    private receiveAttachments;
}
export {};
