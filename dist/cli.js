#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BridgeError } from "./errors.js";
import { listenContinuously, listenOnce } from "./listener.js";
import { clearLoginQr, login, showQrCode, WeixinLoginApi } from "./login.js";
import { normalizeProjectName } from "./message-prefix.js";
import { createDefaultStateStore, ensureMcpToken, } from "./secure-state.js";
import { sendText } from "./sender.js";
import { listSessions, setDefaultSession } from "./sessions.js";
function option(args, name) {
    const index = args.indexOf(name);
    if (index === -1)
        return undefined;
    const value = args[index + 1];
    if (!value)
        throw new BridgeError("INVALID_ARGUMENT", `${name} requires a value`);
    return value;
}
function requireLoggedIn(state) {
    if (!state.account)
        throw new BridgeError("NOT_LOGGED_IN", "Weixin is not logged in");
}
export async function runCli(args, dependencies = createDependencies()) {
    const command = args[0];
    switch (command) {
        case "login": {
            const account = await dependencies.login();
            const state = await dependencies.store.load();
            await dependencies.store.save({ ...state, account });
            return { ok: true, accountId: account.id };
        }
        case "listen": {
            const state = await dependencies.store.load();
            requireLoggedIn(state);
            if (args.includes("--once")) {
                const sessionIds = await dependencies.listenOnce(dependencies.store);
                return { ok: true, sessionIds };
            }
            const controller = new AbortController();
            const stop = () => controller.abort();
            process.once("SIGINT", stop);
            try {
                await dependencies.listenContinuously(dependencies.store, controller.signal);
            }
            finally {
                process.removeListener("SIGINT", stop);
            }
            return { ok: true, stopped: true };
        }
        case "sessions": {
            const state = await dependencies.store.load();
            requireLoggedIn(state);
            return { ok: true, sessions: listSessions(state) };
        }
        case "use": {
            const sessionId = args[1];
            if (!sessionId)
                throw new BridgeError("INVALID_ARGUMENT", "use requires a session id");
            const state = await dependencies.store.load();
            requireLoggedIn(state);
            if (!state.sessions[sessionId]) {
                throw new BridgeError("NO_SESSION", "The requested Weixin session does not exist");
            }
            await dependencies.store.save(setDefaultSession(state, sessionId));
            return { ok: true, defaultSessionId: sessionId };
        }
        case "send": {
            const text = option(args, "--text");
            if (!text)
                throw new BridgeError("INVALID_ARGUMENT", "send requires --text");
            const result = await dependencies.sendText(dependencies.store, text, option(args, "--session"));
            return { ok: true, ...result };
        }
        case "status": {
            const state = await dependencies.store.load();
            requireLoggedIn(state);
            return {
                ok: true,
                loggedIn: true,
                accountId: state.account.id,
                sessionCount: Object.keys(state.sessions).length,
                defaultSessionId: state.defaultSessionId,
            };
        }
        case "mcp": {
            const action = args[1];
            const token = await dependencies.getMcpToken();
            if (action === "token")
                return { ok: true, token };
            if (action === "config") {
                const projectName = normalizeProjectName(option(args, "--project"));
                const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
                const stdioPath = path.basename(currentDirectory) === "dist"
                    ? path.join(currentDirectory, "mcp", "stdio.js")
                    : path.resolve(currentDirectory, "../dist/mcp/stdio.js");
                return {
                    ok: true,
                    config: {
                        command: process.execPath,
                        args: [stdioPath],
                        env: {
                            WEIXIN_BRIDGE_MCP_URL: "http://127.0.0.1:17890/mcp",
                            WEIXIN_BRIDGE_MCP_TOKEN: token,
                            WEIXIN_BRIDGE_PROJECT_NAME: projectName,
                        },
                    },
                };
            }
            throw new BridgeError("INVALID_ARGUMENT", "Usage: weixin-bridge mcp <token|config>");
        }
        case "logout":
            await dependencies.store.clear();
            return { ok: true, loggedOut: true };
        default:
            throw new BridgeError("INVALID_ARGUMENT", "Usage: weixin-bridge <login|listen|sessions|use|send|status|mcp|logout>");
    }
}
function createDependencies() {
    const store = createDefaultStateStore();
    return {
        store,
        login: async () => {
            await clearLoginQr();
            try {
                return await login({
                    api: new WeixinLoginApi(),
                    showQr: showQrCode,
                    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
                });
            }
            finally {
                await clearLoginQr();
            }
        },
        listenOnce: (value) => listenOnce(value),
        listenContinuously: (value, signal) => listenContinuously(value, signal, (sessionIds) => {
            process.stderr.write(`已更新会话：${sessionIds.join(", ")}\n`);
        }),
        sendText: (value, text, sessionId) => sendText(value, text, sessionId),
        getMcpToken: async () => {
            const state = await store.load();
            const ensured = ensureMcpToken(state);
            if (ensured.state !== state)
                await store.save(ensured.state);
            return ensured.token;
        },
    };
}
async function main() {
    try {
        const result = await runCli(process.argv.slice(2));
        process.stdout.write(`${JSON.stringify(result)}\n`);
    }
    catch (error) {
        const publicError = error instanceof BridgeError
            ? error
            : new BridgeError("INTERNAL_ERROR", "Unexpected bridge failure", error);
        if (process.env.WEIXIN_BRIDGE_DEBUG === "1" && !(error instanceof BridgeError)) {
            process.stderr.write(`${String(error)}\n`);
        }
        process.stdout.write(`${JSON.stringify(publicError.toJSON())}\n`);
        process.exitCode = 1;
    }
}
const invokedPath = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === invokedPath) {
    await main();
}
//# sourceMappingURL=cli.js.map