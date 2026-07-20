import { MessageCipher } from "../crypto/message-crypto.js";
import type { AttachmentRecord } from "../media/media-types.js";
export type MessageDirection = "inbound" | "outbound";
export type MessageSource = "weixin" | "web" | "mcp";
export type MessageStatus = "received" | "sending" | "sent" | "failed";
export type MessageRecord = {
    id: string;
    remoteMessageId?: string;
    direction: MessageDirection;
    source: MessageSource;
    content: string;
    createdAt: number;
    status: MessageStatus;
    errorCode?: string;
    attachments?: AttachmentRecord[];
};
export declare class MessageRepository {
    private readonly cipher;
    private readonly database;
    constructor(databasePath: string, cipher: MessageCipher);
    insert(message: MessageRecord): boolean;
    list(options: {
        limit: number;
        before?: number;
    }): MessageRecord[];
    get(id: string): MessageRecord | undefined;
    updateStatus(id: string, status: MessageStatus, errorCode?: string): void;
    insertAttachment(attachment: AttachmentRecord): void;
    updateAttachment(id: string, values: {
        status: AttachmentRecord["status"];
        errorCode?: string;
        localFile?: string;
        sha256?: string;
        size?: number;
        mimeType?: string;
        fileName?: string;
    }): void;
    getAttachment(id: string): AttachmentRecord | undefined;
    listAttachments(messageId: string): AttachmentRecord[];
    listStoredAttachments(): AttachmentRecord[];
    countSince(timestamp: number): {
        inbound: number;
        outbound: number;
    };
    close(): void;
    private toRecord;
    private toAttachment;
}
