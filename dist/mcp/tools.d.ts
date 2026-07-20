import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { type AttachmentKind } from "../media/media-types.js";
import type { RuntimeStatus } from "../runtime/event-bus.js";
import type { MessageRecord, MessageRepository } from "../storage/message-repository.js";
type McpRuntime = {
    getStatus(): RuntimeStatus;
    send(text: string, source: "mcp"): Promise<MessageRecord>;
    syncNow(): Promise<string[]>;
    sendMedia?(input: {
        content: Buffer;
        fileName: string;
        mimeType: string;
        kind: AttachmentKind;
        caption: string;
        source: "mcp";
    }): Promise<MessageRecord>;
};
export declare function createWeixinMcpServer(options: {
    repository: MessageRepository;
    runtime: McpRuntime;
    getSession(): Promise<{
        id: string;
        lastMessageAt: number;
    } | undefined>;
    mediaStore?: {
        read(fileName: string): Promise<Buffer>;
        pathFor?(fileName: string): string;
    };
    projectName?: string;
}): McpServer;
export {};
