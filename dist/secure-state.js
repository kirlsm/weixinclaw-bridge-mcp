import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BridgeError } from "./errors.js";
export function emptyState() {
    return { version: 1, syncBuf: "", sessions: {} };
}
export function ensureMessageKey(state) {
    if (state.messageKey) {
        const key = Buffer.from(state.messageKey, "base64");
        if (key.length !== 32)
            throw new BridgeError("STATE_CORRUPT", "Message key is invalid");
        return { state, key };
    }
    const key = crypto.randomBytes(32);
    return { state: { ...state, messageKey: key.toString("base64") }, key };
}
export function ensureMcpToken(state) {
    if (state.mcpToken)
        return { state, token: state.mcpToken };
    const token = crypto.randomBytes(32).toString("base64url");
    return { state: { ...state, mcpToken: token }, token };
}
function isBridgeState(value) {
    if (value === null || typeof value !== "object")
        return false;
    const state = value;
    return (state.version === 1 &&
        typeof state.syncBuf === "string" &&
        state.sessions !== null &&
        typeof state.sessions === "object");
}
export class SecureStateStore {
    options;
    constructor(options) {
        this.options = options;
    }
    async load() {
        const cipherText = await this.options.readText(this.options.statePath);
        if (cipherText === undefined)
            return emptyState();
        try {
            const plainText = await this.options.protector.unprotect(cipherText);
            const value = JSON.parse(plainText);
            if (!isBridgeState(value))
                throw new Error("Invalid state shape");
            return value;
        }
        catch (error) {
            throw new BridgeError("STATE_CORRUPT", "Local bridge state cannot be decrypted", error);
        }
    }
    async save(state) {
        const cipherText = await this.options.protector.protect(JSON.stringify(state));
        await this.options.writeText(this.options.statePath, cipherText);
    }
    async clear() {
        await this.options.deleteFile(this.options.statePath);
    }
}
export function createMemoryProtector() {
    return {
        async protect(plainText) {
            return Buffer.from(plainText, "utf8").toString("base64");
        },
        async unprotect(cipherText) {
            const normalized = cipherText.trim();
            if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized) || normalized.length % 4 !== 0) {
                throw new Error("Invalid protected content");
            }
            return Buffer.from(normalized, "base64").toString("utf8");
        },
    };
}
function resolveDpapiScript() {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const candidates = [
        path.resolve(currentDir, "../scripts/dpapi.ps1"),
        path.resolve(currentDir, "../../scripts/dpapi.ps1"),
        path.resolve(process.cwd(), "scripts/dpapi.ps1"),
    ];
    const found = candidates.find((candidate) => existsSync(candidate));
    if (!found)
        throw new BridgeError("INTERNAL_ERROR", "DPAPI helper script is missing");
    return found;
}
function runDpapi(mode, value) {
    return new Promise((resolve, reject) => {
        const child = spawn("powershell.exe", [
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            resolveDpapiScript(),
            mode,
        ], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
        let stdout = "";
        let stderr = "";
        child.stdout.setEncoding("utf8").on("data", (chunk) => {
            stdout += chunk;
        });
        child.stderr.setEncoding("utf8").on("data", (chunk) => {
            stderr += chunk;
        });
        child.on("error", (error) => reject(error));
        child.on("close", (code) => {
            if (code === 0)
                resolve(stdout);
            else
                reject(new Error(`DPAPI helper failed (${code}): ${stderr.trim()}`));
        });
        child.stdin.end(value, "utf8");
    });
}
export function createDpapiProtector() {
    return {
        protect: (plainText) => runDpapi("protect", plainText),
        unprotect: (cipherText) => runDpapi("unprotect", cipherText),
    };
}
export function defaultStatePath() {
    const root = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(root, "CodexWeixinBridge", "state.enc");
}
async function readOptional(filePath) {
    try {
        return await readFile(filePath, "utf8");
    }
    catch (error) {
        if (error.code === "ENOENT")
            return undefined;
        throw error;
    }
}
async function writeAtomic(filePath, value) {
    await mkdir(path.dirname(filePath), { recursive: true });
    const temporary = `${filePath}.${process.pid}.tmp`;
    await writeFile(temporary, value, { encoding: "utf8", mode: 0o600 });
    await rename(temporary, filePath);
}
export function createDefaultStateStore() {
    return new SecureStateStore({
        statePath: defaultStatePath(),
        protector: createDpapiProtector(),
        readText: readOptional,
        writeText: writeAtomic,
        deleteFile: async (filePath) => {
            await rm(filePath, { force: true });
        },
    });
}
//# sourceMappingURL=secure-state.js.map