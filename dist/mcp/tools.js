import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { lstat, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { FILE_MAX_BYTES, IMAGE_MAX_BYTES } from "../media/media-types.js";
import { detectMime } from "../media/media-utils.js";
import { prefixMessage } from "../message-prefix.js";
function result(value) {
    return {
        content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
        structuredContent: value,
    };
}
export function createWeixinMcpServer(options) {
    const server = new McpServer({ name: "weixin-bridge", version: "0.2.0" });
    server.registerTool("weixin_status", { description: "获取微信桥接服务、连接和同步状态" }, async () => result({ ok: true, runtime: options.runtime.getStatus() }));
    async function sendLocalMedia(filePath, kind, caption) {
        if (!options.runtime.sendMedia)
            throw new Error("Media support is unavailable");
        if (!path.isAbsolute(filePath))
            throw new Error("Media path must be absolute");
        const info = await lstat(filePath);
        if (!info.isFile() || info.isSymbolicLink())
            throw new Error("Media path must be a regular file");
        const limit = kind === "image" ? IMAGE_MAX_BYTES : FILE_MAX_BYTES;
        if (info.size > limit)
            throw new Error("Media file is too large");
        const content = await readFile(filePath);
        const mimeType = detectMime(content, filePath);
        if (kind === "image" && !mimeType.startsWith("image/"))
            throw new Error("File is not a supported image");
        return options.runtime.sendMedia({ content, fileName: path.basename(filePath), mimeType, kind, caption: prefixMessage(options.projectName, caption), source: "mcp" });
    }
    server.registerTool("weixin_send_image", {
        description: "发送本机图片到当前微信会话",
        inputSchema: { path: z.string().min(1), caption: z.string().max(10_000).default("") },
    }, async ({ path: filePath, caption }) => result({ ok: true, message: await sendLocalMedia(filePath, "image", caption) }));
    server.registerTool("weixin_send_file", {
        description: "发送本机文件到当前微信会话",
        inputSchema: { path: z.string().min(1), caption: z.string().max(10_000).default("") },
    }, async ({ path: filePath, caption }) => result({ ok: true, message: await sendLocalMedia(filePath, "file", caption) }));
    server.registerTool("weixin_get_attachment", {
        description: "获取一个微信附件的脱敏元数据",
        inputSchema: { id: z.string().min(1) },
    }, async ({ id }) => {
        const attachment = options.repository.getAttachment(id);
        if (!attachment)
            throw new Error("Attachment not found");
        const { localFile: _private, ...metadata } = attachment;
        return result({ ok: true, attachment: { ...metadata, localPath: attachment.localFile && options.mediaStore?.pathFor ? options.mediaStore.pathFor(attachment.localFile) : undefined } });
    });
    server.registerTool("weixin_save_attachment", {
        description: "将已接收附件解密保存到明确指定的绝对路径",
        inputSchema: { id: z.string().min(1), path: z.string().min(1) },
    }, async ({ id, path: outputPath }) => {
        if (!path.isAbsolute(outputPath))
            throw new Error("Output path must be absolute");
        const attachment = options.repository.getAttachment(id);
        if (!attachment?.localFile || attachment.status !== "available" || !options.mediaStore)
            throw new Error("Attachment content is unavailable");
        const content = await options.mediaStore.read(attachment.localFile);
        await writeFile(outputPath, content, { flag: "wx", mode: 0o600 });
        return result({ ok: true, id, path: outputPath, size: content.length });
    });
    server.registerTool("weixin_get_messages", {
        description: "读取当前微信会话的加密历史消息",
        inputSchema: {
            limit: z.number().int().min(1).max(100).default(50),
            before: z.number().int().optional(),
        },
    }, async ({ limit, before }) => result({ ok: true, messages: options.repository.list({ limit, before }) }));
    server.registerTool("weixin_send_message", {
        description: "通过当前 Agent 向默认微信会话发送纯文本消息",
        inputSchema: { text: z.string().min(1).max(10_000) },
    }, async ({ text }) => result({ ok: true, message: await options.runtime.send(prefixMessage(options.projectName, text), "mcp") }));
    server.registerTool("weixin_sync_now", { description: "立即触发一次微信消息同步" }, async () => result({ ok: true, sessionIds: await options.runtime.syncNow() }));
    server.registerTool("weixin_get_current_session", { description: "获取当前默认微信会话的脱敏信息" }, async () => result({ ok: true, session: await options.getSession() }));
    server.registerResource("current-conversation", "weixin://conversation/current", { title: "当前微信会话", mimeType: "application/json" }, async (uri) => ({
        contents: [
            {
                uri: uri.href,
                mimeType: "application/json",
                text: JSON.stringify({
                    session: await options.getSession(),
                    messages: options.repository.list({ limit: 50 }),
                }),
            },
        ],
    }));
    return server;
}
//# sourceMappingURL=tools.js.map