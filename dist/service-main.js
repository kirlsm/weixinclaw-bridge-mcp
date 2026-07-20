#!/usr/bin/env node
import { access, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createBridgeService } from "./service.js";
import { createDefaultStateStore, defaultStatePath } from "./secure-state.js";
const dataDirectory = path.dirname(defaultStatePath());
const stopRequestPath = path.join(dataDirectory, "stop.request");
const pidPath = path.join(dataDirectory, "service.pid");
const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../web-dist");
const port = Number(process.env.WEIXIN_BRIDGE_PORT ?? 17890);
await rm(stopRequestPath, { force: true });
const service = await createBridgeService({
    store: createDefaultStateStore(),
    databasePath: path.join(dataDirectory, "bridge.db"),
    webRoot,
    port,
    autoSync: true,
});
const address = await service.start();
await writeFile(pidPath, String(process.pid), "utf8");
process.stdout.write(`Weixin Bridge listening on http://${address.host}:${address.port}\n`);
let shuttingDown = false;
async function shutdown() {
    if (shuttingDown)
        return;
    shuttingDown = true;
    clearInterval(stopWatcher);
    await service.stop();
    await rm(pidPath, { force: true });
    await rm(stopRequestPath, { force: true });
    process.exit(0);
}
const stopWatcher = setInterval(async () => {
    try {
        await access(stopRequestPath);
        await shutdown();
    }
    catch {
        // No stop request.
    }
}, 500);
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
//# sourceMappingURL=service-main.js.map