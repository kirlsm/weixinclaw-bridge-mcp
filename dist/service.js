import { mkdir } from "node:fs/promises";
import path from "node:path";
import { ILinkClient } from "./api-client.js";
import { MessageCipher } from "./crypto/message-crypto.js";
import { createWeixinMcpServer } from "./mcp/tools.js";
import { MediaStore } from "./media/media-store.js";
import { weixinImageFileName } from "./media/media-utils.js";
import { WeixinCdnClient } from "./media/weixin-cdn.js";
import { EventBus } from "./runtime/event-bus.js";
import { WeixinRuntime } from "./runtime/weixin-runtime.js";
import { createBridgeHttpServer } from "./server/http-server.js";
import { ensureMcpToken, ensureMessageKey, } from "./secure-state.js";
import { MessageRepository } from "./storage/message-repository.js";
export async function createBridgeService(options) {
    let state = await options.store.load();
    const messageKey = ensureMessageKey(state);
    state = messageKey.state;
    const mcpToken = ensureMcpToken(state);
    state = mcpToken.state;
    await options.store.save(state);
    await mkdir(path.dirname(options.databasePath), { recursive: true });
    const repository = new MessageRepository(options.databasePath, new MessageCipher(messageKey.key));
    const events = new EventBus();
    const mediaStore = new MediaStore(options.mediaDirectory ?? path.join(path.dirname(options.databasePath), "media"), messageKey.key);
    for (const attachment of repository.listStoredAttachments()) {
        if (!attachment.localFile)
            continue;
        try {
            const imageTimestamp = attachment.kind === "image" ? /^image-(\d+)\.bin$/.exec(attachment.fileName) : null;
            const preferredName = imageTimestamp ? weixinImageFileName(Number(imageTimestamp[1]), attachment.mimeType) : attachment.fileName;
            const migrated = await mediaStore.migrateLegacy(attachment.localFile, preferredName);
            if (migrated !== attachment.localFile)
                repository.updateAttachment(attachment.id, { status: attachment.status, localFile: migrated, fileName: migrated });
        }
        catch {
            repository.updateAttachment(attachment.id, { status: "failed", errorCode: "MEDIA_MIGRATION_FAILED" });
        }
    }
    const client = options.client ??
        new ILinkClient({
            baseUrl: state.account?.baseUrl ?? "https://ilinkai.weixin.qq.com",
            token: state.account?.token,
        });
    const runtime = new WeixinRuntime({
        store: options.store,
        repository,
        events,
        client,
        mediaStore,
        cdn: new WeixinCdnClient({ api: client }),
    });
    const httpServer = createBridgeHttpServer({
        host: "127.0.0.1",
        port: options.port,
        webRoot: options.webRoot,
        repository,
        mediaStore,
        events,
        runtime,
        mcp: {
            token: mcpToken.token,
            createServer: (projectName) => createWeixinMcpServer({
                repository,
                runtime,
                mediaStore,
                getSession: async () => {
                    const latest = await options.store.load();
                    const id = latest.defaultSessionId;
                    const session = id ? latest.sessions[id] : undefined;
                    return session ? { id: session.id, lastMessageAt: session.lastMessageAt } : undefined;
                },
                projectName,
            }),
        },
    });
    let stopping = false;
    let syncLoop;
    async function runSyncLoop() {
        while (!stopping) {
            try {
                await runtime.syncNow();
            }
            catch {
                await new Promise((resolve) => setTimeout(resolve, 5_000));
            }
        }
    }
    return {
        runtime,
        repository,
        mcpToken: mcpToken.token,
        async start() {
            const address = await httpServer.start();
            if (options.autoSync)
                syncLoop = runSyncLoop();
            return address;
        },
        async stop() {
            stopping = true;
            if (syncLoop)
                await syncLoop;
            await runtime.stop();
            await httpServer.stop();
            repository.close();
        },
    };
}
//# sourceMappingURL=service.js.map