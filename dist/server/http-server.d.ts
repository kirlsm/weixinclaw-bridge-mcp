import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AttachmentKind } from "../media/media-types.js";
import type { EventBus, RuntimeStatus } from "../runtime/event-bus.js";
import type { MessageRecord, MessageRepository } from "../storage/message-repository.js";
type RuntimeLike = {
    getStatus(): RuntimeStatus;
    send(text: string, source: "web" | "mcp"): Promise<MessageRecord>;
    syncNow(): Promise<string[]>;
    sendMedia?(input: {
        content: Buffer;
        fileName: string;
        mimeType: string;
        kind: AttachmentKind;
        caption: string;
        source: "web" | "mcp";
    }): Promise<MessageRecord>;
};
type MediaStoreLike = {
    read(fileName: string): Promise<Buffer>;
};
export declare function createBridgeHttpServer(options: {
    host: "127.0.0.1";
    port: number;
    repository: MessageRepository;
    events: EventBus;
    runtime: RuntimeLike;
    mediaStore?: MediaStoreLike;
    webRoot?: string;
    mcp?: {
        token: string;
        createServer(projectName?: string): McpServer;
    };
}): {
    start(): Promise<{
        host: string;
        port: number;
    }>;
    stop(): Promise<void>;
};
export {};
