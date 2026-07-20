import crypto from "node:crypto";
import { BridgeError } from "../errors.js";
import { applyUpdates } from "../listener.js";
import { buildFileRequest, buildImageRequest } from "../media/media-sender.js";
import { FILE_MAX_BYTES, IMAGE_MAX_BYTES } from "../media/media-types.js";
import { detectMime, sanitizeFileName, weixinImageFileName } from "../media/media-utils.js";
import { buildTextRequest, resolveTargetSession } from "../sender.js";
export class WeixinRuntime {
    dependencies;
    notifiedStart = false;
    status = {
        running: false,
        syncing: false,
        connection: "stopped",
    };
    constructor(dependencies) {
        this.dependencies = dependencies;
    }
    getStatus() {
        return { ...this.status };
    }
    async syncNow() {
        const state = await this.dependencies.store.load();
        if (!state.account)
            throw new BridgeError("NOT_LOGGED_IN", "Weixin is not logged in");
        this.setStatus({ running: true, syncing: true, connection: "connected" });
        if (!this.notifiedStart) {
            await this.dependencies.client.post("ilink/bot/msg/notifystart", {});
            this.notifiedStart = true;
        }
        try {
            const response = (await this.dependencies.client.post("ilink/bot/getupdates", { get_updates_buf: state.syncBuf }, 40_000));
            const updated = applyUpdates(state, response);
            await this.dependencies.store.save(updated.state);
            for (const incoming of response.msgs ?? []) {
                const content = (incoming.item_list ?? [])
                    .filter((item) => item.type === 1 && item.text_item?.text)
                    .map((item) => item.text_item.text.trim())
                    .filter(Boolean)
                    .join("\n");
                const mediaItems = (incoming.item_list ?? []).filter((item) => item.type === 2 || item.type === 4);
                if (!content && mediaItems.length === 0)
                    continue;
                const message = {
                    id: crypto.randomUUID(),
                    remoteMessageId: incoming.message_id === undefined ? undefined : String(incoming.message_id),
                    direction: "inbound",
                    source: "weixin",
                    content,
                    createdAt: incoming.create_time_ms ?? Date.now(),
                    status: "received",
                };
                if (!this.dependencies.repository.insert(message))
                    continue;
                this.dependencies.events.emit({ type: "message", message });
                await this.receiveAttachments(message, mediaItems);
            }
            this.setStatus({
                running: true,
                syncing: false,
                connection: "connected",
                lastSyncAt: Date.now(),
            });
            return updated.sessionIds;
        }
        catch (error) {
            const code = error instanceof BridgeError ? error.code : "API_ERROR";
            this.setStatus({
                running: true,
                syncing: false,
                connection: code === "TOKEN_EXPIRED" ? "login-required" : "reconnecting",
                errorCode: code,
            });
            throw error;
        }
    }
    async send(text, source) {
        if (!text.trim())
            throw new BridgeError("INVALID_ARGUMENT", "Message text must not be blank");
        const state = await this.dependencies.store.load();
        if (!state.account)
            throw new BridgeError("NOT_LOGGED_IN", "Weixin is not logged in");
        const session = resolveTargetSession(state);
        const id = crypto.randomUUID();
        const message = {
            id,
            direction: "outbound",
            source,
            content: text,
            createdAt: Date.now(),
            status: "sending",
        };
        this.dependencies.repository.insert(message);
        this.dependencies.events.emit({ type: "message", message });
        try {
            await this.dependencies.client.post("ilink/bot/sendmessage", buildTextRequest({
                to: session.userId,
                contextToken: session.contextToken,
                text,
                clientId: `weixin-bridge-${id}`,
            }));
            this.dependencies.repository.updateStatus(id, "sent");
            const sent = { ...message, status: "sent" };
            this.dependencies.events.emit({ type: "message", message: sent });
            return sent;
        }
        catch (error) {
            const code = error instanceof BridgeError ? error.code : "API_ERROR";
            this.dependencies.repository.updateStatus(id, "failed", code);
            const failed = { ...message, status: "failed", errorCode: code };
            this.dependencies.events.emit({ type: "message", message: failed });
            throw error;
        }
    }
    async sendMedia(input) {
        if (!this.dependencies.cdn || !this.dependencies.mediaStore)
            throw new BridgeError("INTERNAL_ERROR", "Media support is unavailable");
        const limit = input.kind === "image" ? IMAGE_MAX_BYTES : FILE_MAX_BYTES;
        if (input.content.length > limit)
            throw new BridgeError("INVALID_ARGUMENT", "Attachment is too large");
        const state = await this.dependencies.store.load();
        if (!state.account)
            throw new BridgeError("NOT_LOGGED_IN", "Weixin is not logged in");
        const session = resolveTargetSession(state);
        const id = crypto.randomUUID();
        const attachmentId = crypto.randomUUID();
        const fileName = sanitizeFileName(input.fileName, input.kind === "image" ? "image.bin" : "file.bin");
        const local = await this.dependencies.mediaStore.save(input.content, fileName);
        const attachment = { id: attachmentId, messageId: id, kind: input.kind, fileName: local.fileName, mimeType: input.mimeType, size: input.content.length, sha256: local.sha256, status: "available", localFile: local.fileName };
        const { localFile: _private, ...publicAttachment } = attachment;
        const message = { id, direction: "outbound", source: input.source, content: input.caption.trim(), createdAt: Date.now(), status: "sending", attachments: [publicAttachment] };
        this.dependencies.repository.insert(message);
        this.dependencies.repository.insertAttachment(attachment);
        this.dependencies.events.emit({ type: "message", message });
        try {
            if (message.content) {
                await this.dependencies.client.post("ilink/bot/sendmessage", buildTextRequest({ to: session.userId, contextToken: session.contextToken, text: message.content, clientId: `weixin-bridge-${crypto.randomUUID()}` }));
            }
            const uploaded = await this.dependencies.cdn.upload({ content: input.content, kind: input.kind, toUserId: session.userId });
            const request = input.kind === "image"
                ? buildImageRequest({ to: session.userId, contextToken: session.contextToken, clientId: `weixin-bridge-${id}`, uploaded })
                : buildFileRequest({ to: session.userId, contextToken: session.contextToken, clientId: `weixin-bridge-${id}`, uploaded, fileName });
            await this.dependencies.client.post("ilink/bot/sendmessage", request);
            this.dependencies.repository.updateStatus(id, "sent");
            const sent = { ...message, status: "sent" };
            this.dependencies.events.emit({ type: "message", message: sent });
            return sent;
        }
        catch (error) {
            const code = error instanceof BridgeError ? error.code : "API_ERROR";
            this.dependencies.repository.updateStatus(id, "failed", code);
            const failed = { ...message, status: "failed", errorCode: code };
            this.dependencies.events.emit({ type: "message", message: failed });
            throw error;
        }
    }
    async stop() {
        if (this.notifiedStart) {
            try {
                await this.dependencies.client.post("ilink/bot/msg/notifystop", {});
            }
            catch {
                // Best-effort shutdown notification.
            }
        }
        this.notifiedStart = false;
        this.setStatus({ running: false, syncing: false, connection: "stopped" });
    }
    setStatus(status) {
        this.status = status;
        this.dependencies.events.emit({ type: "status", status: this.getStatus() });
    }
    async receiveAttachments(message, items) {
        if (!this.dependencies.cdn || !this.dependencies.mediaStore)
            return;
        for (const item of items) {
            const kind = item.type === 2 ? "image" : "file";
            const media = kind === "image" ? item.image_item?.media : item.file_item?.media;
            const aesKey = kind === "image" && item.image_item?.aeskey
                ? Buffer.from(item.image_item.aeskey, "hex").toString("base64")
                : media?.aes_key;
            if (!media || !aesKey)
                continue;
            const attachmentId = crypto.randomUUID();
            const declaredSize = kind === "image" ? Number(item.image_item?.mid_size ?? 0) : Number(item.file_item?.len ?? 0);
            const limit = kind === "image" ? IMAGE_MAX_BYTES : FILE_MAX_BYTES;
            const fileName = kind === "image" ? `image-${message.createdAt}.bin` : sanitizeFileName(item.file_item?.file_name ?? "file.bin", "file.bin");
            const tooLarge = declaredSize > limit;
            this.dependencies.repository.insertAttachment({ id: attachmentId, messageId: message.id, kind, fileName, mimeType: "application/octet-stream", size: declaredSize, status: tooLarge ? "too_large" : "pending", errorCode: tooLarge ? "TOO_LARGE" : undefined });
            if (tooLarge)
                continue;
            try {
                const content = await this.dependencies.cdn.download({ fullUrl: media.full_url, queryParam: media.encrypt_query_param, aesKey, maxBytes: limit });
                const mimeType = detectMime(content, fileName);
                const preferredName = kind === "image" ? weixinImageFileName(message.createdAt, mimeType) : fileName;
                const local = await this.dependencies.mediaStore.save(content, preferredName);
                this.dependencies.repository.updateAttachment(attachmentId, { status: "available", localFile: local.fileName, fileName: local.fileName, sha256: local.sha256, size: content.length, mimeType });
            }
            catch {
                this.dependencies.repository.updateAttachment(attachmentId, { status: "failed", errorCode: "MEDIA_DOWNLOAD_FAILED" });
            }
        }
        const updated = this.dependencies.repository.get(message.id);
        if (updated)
            this.dependencies.events.emit({ type: "message", message: updated });
    }
}
//# sourceMappingURL=weixin-runtime.js.map