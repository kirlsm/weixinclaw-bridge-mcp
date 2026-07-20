import crypto from "node:crypto";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { BridgeError } from "../errors.js";
import { FILE_MAX_BYTES } from "../media/media-types.js";
import { prefixMessage } from "../message-prefix.js";
import { parseCookies, validateRequestOrigin } from "./security.js";
function json(response, status, body) {
    response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(body));
}
async function readJson(request) {
    if (!(request.headers["content-type"] ?? "").startsWith("application/json")) {
        throw new BridgeError("INVALID_ARGUMENT", "JSON Content-Type is required");
    }
    let body = "";
    for await (const chunk of request) {
        body += chunk;
        if (body.length > 64 * 1024)
            throw new BridgeError("INVALID_ARGUMENT", "Request is too large");
    }
    try {
        return JSON.parse(body || "{}");
    }
    catch (error) {
        throw new BridgeError("INVALID_ARGUMENT", "Request JSON is invalid", error);
    }
}
async function readMultipart(request) {
    const contentType = request.headers["content-type"] ?? "";
    const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType)?.slice(1).find(Boolean);
    if (!contentType.startsWith("multipart/form-data") || !boundary)
        throw new BridgeError("INVALID_ARGUMENT", "Multipart form data is required");
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        const value = Buffer.from(chunk);
        size += value.length;
        if (size > FILE_MAX_BYTES + 1024 * 1024)
            throw new BridgeError("INVALID_ARGUMENT", "Request is too large");
        chunks.push(value);
    }
    const parts = Buffer.concat(chunks).toString("latin1").split(`--${boundary}`).slice(1, -1);
    const fields = {};
    let file;
    for (const part of parts) {
        const normalized = part.replace(/^\r\n/, "").replace(/\r\n$/, "");
        const separator = normalized.indexOf("\r\n\r\n");
        if (separator < 0)
            continue;
        const headers = normalized.slice(0, separator);
        const body = normalized.slice(separator + 4);
        const disposition = /content-disposition:\s*form-data;\s*name="([^"]+)"(?:;\s*filename="([^"]*)")?/i.exec(headers);
        if (!disposition)
            continue;
        const name = disposition[1];
        if (disposition[2] !== undefined) {
            const mimeType = /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim() ?? "application/octet-stream";
            file = { content: Buffer.from(body, "latin1"), fileName: disposition[2], mimeType };
        }
        else {
            fields[name] = Buffer.from(body, "latin1").toString("utf8");
        }
    }
    if (!file)
        throw new BridgeError("INVALID_ARGUMENT", "A file is required");
    return { fields, file };
}
export function createBridgeHttpServer(options) {
    if (options.host !== "127.0.0.1") {
        throw new BridgeError("HOST_NOT_ALLOWED", "Bridge server must bind to 127.0.0.1");
    }
    const sessions = new Map();
    const sseClients = new Set();
    let activePort = options.port;
    const unsubscribe = options.events.subscribe((event) => {
        const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
        for (const client of sseClients)
            client.write(payload);
    });
    const server = http.createServer(async (request, response) => {
        response.setHeader("x-content-type-options", "nosniff");
        response.setHeader("x-frame-options", "DENY");
        response.setHeader("content-security-policy", "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'");
        try {
            validateRequestOrigin({
                host: request.headers.host,
                origin: request.headers.origin,
                port: activePort,
            });
            const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
            if (request.method === "GET" && url.pathname === "/favicon.ico") {
                response.writeHead(204);
                response.end();
                return;
            }
            if (url.pathname === "/mcp") {
                if (request.headers.authorization !== `Bearer ${options.mcp?.token ?? ""}`) {
                    json(response, 401, { ok: false, error: "UNAUTHORIZED" });
                    return;
                }
                if (!options.mcp || request.method !== "POST") {
                    json(response, 405, { ok: false, error: "METHOD_NOT_ALLOWED" });
                    return;
                }
                const projectHeader = request.headers["x-weixin-bridge-project"];
                const encodedProject = Array.isArray(projectHeader) ? projectHeader[0] : projectHeader;
                let projectName = encodedProject;
                if (encodedProject) {
                    try {
                        projectName = decodeURIComponent(encodedProject);
                    }
                    catch { /* Send tools will reject it. */ }
                }
                const mcpServer = options.mcp.createServer(projectName);
                const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
                await mcpServer.connect(transport);
                await transport.handleRequest(request, response);
                response.on("close", () => {
                    void transport.close();
                    void mcpServer.close();
                });
                return;
            }
            if (request.method === "GET" && url.pathname === "/api/bootstrap") {
                const sessionId = crypto.randomBytes(24).toString("base64url");
                const csrfToken = crypto.randomBytes(24).toString("base64url");
                sessions.set(sessionId, csrfToken);
                response.setHeader("set-cookie", `bridge_session=${sessionId}; HttpOnly; SameSite=Strict; Path=/`);
                json(response, 200, { ok: true, csrfToken });
                return;
            }
            if (request.method === "GET" && url.pathname === "/api/status") {
                const now = new Date();
                const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
                json(response, 200, {
                    ok: true,
                    runtime: options.runtime.getStatus(),
                    today: options.repository.countSince(startOfDay),
                });
                return;
            }
            if (request.method === "GET" && url.pathname === "/api/messages") {
                const limit = Number(url.searchParams.get("limit") ?? 50);
                const beforeValue = url.searchParams.get("before");
                json(response, 200, {
                    ok: true,
                    messages: options.repository.list({
                        limit: Number.isFinite(limit) ? limit : 50,
                        before: beforeValue === null ? undefined : Number(beforeValue),
                    }),
                });
                return;
            }
            if (request.method === "GET" && url.pathname === "/api/events") {
                response.writeHead(200, {
                    "content-type": "text/event-stream",
                    "cache-control": "no-cache",
                    connection: "keep-alive",
                });
                response.write(": connected\n\n");
                sseClients.add(response);
                request.on("close", () => sseClients.delete(response));
                return;
            }
            const attachmentMatch = request.method === "GET" ? /^\/api\/attachments\/([^/]+)\/content$/.exec(url.pathname) : null;
            if (attachmentMatch) {
                const attachment = options.repository.getAttachment(decodeURIComponent(attachmentMatch[1]));
                if (!attachment || attachment.status !== "available" || !attachment.localFile || !options.mediaStore) {
                    json(response, 404, { ok: false, error: "NOT_FOUND" });
                    return;
                }
                const content = await options.mediaStore.read(attachment.localFile);
                response.writeHead(200, {
                    "content-type": attachment.mimeType,
                    "content-length": content.length,
                    "content-disposition": `${attachment.kind === "image" ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
                    "cache-control": "private, no-store",
                });
                response.end(content);
                return;
            }
            if (request.method === "POST") {
                const cookies = parseCookies(request.headers.cookie);
                const expectedCsrf = cookies.bridge_session
                    ? sessions.get(cookies.bridge_session)
                    : undefined;
                if (!expectedCsrf || request.headers["x-csrf-token"] !== expectedCsrf) {
                    json(response, 403, { ok: false, error: "UNAUTHORIZED" });
                    return;
                }
                if (url.pathname === "/api/messages") {
                    const body = await readJson(request);
                    if (typeof body.text !== "string" || !body.text.trim()) {
                        throw new BridgeError("INVALID_ARGUMENT", "Message text is required");
                    }
                    json(response, 200, { ok: true, message: await options.runtime.send(prefixMessage("Web", body.text), "web") });
                    return;
                }
                if (url.pathname === "/api/media/send") {
                    if (!options.runtime.sendMedia)
                        throw new BridgeError("INTERNAL_ERROR", "Media support is unavailable");
                    const form = await readMultipart(request);
                    const kind = form.fields.kind === "image" ? "image" : "file";
                    json(response, 200, { ok: true, message: await options.runtime.sendMedia({ content: form.file.content, fileName: form.file.fileName, mimeType: form.file.mimeType, kind, caption: prefixMessage("Web", form.fields.caption ?? ""), source: "web" }) });
                    return;
                }
                if (url.pathname === "/api/sync") {
                    json(response, 200, { ok: true, sessionIds: await options.runtime.syncNow() });
                    return;
                }
            }
            if (request.method === "GET" && options.webRoot) {
                const relative = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
                const webRoot = path.resolve(options.webRoot);
                const filePath = path.resolve(webRoot, relative);
                if (filePath === webRoot || !filePath.startsWith(`${webRoot}${path.sep}`)) {
                    json(response, 403, { ok: false, error: "HOST_NOT_ALLOWED" });
                    return;
                }
                try {
                    const body = await readFile(filePath);
                    const extension = path.extname(filePath).toLowerCase();
                    const contentType = extension === ".html"
                        ? "text/html; charset=utf-8"
                        : extension === ".js"
                            ? "application/javascript; charset=utf-8"
                            : extension === ".css"
                                ? "text/css; charset=utf-8"
                                : "application/octet-stream";
                    response.writeHead(200, { "content-type": contentType });
                    response.end(body);
                    return;
                }
                catch {
                    // Fall through to the JSON 404.
                }
            }
            json(response, 404, { ok: false, error: "NOT_FOUND" });
        }
        catch (error) {
            const publicError = error instanceof BridgeError
                ? error
                : new BridgeError("INTERNAL_ERROR", "Unexpected server failure", error);
            json(response, publicError.code === "HOST_NOT_ALLOWED" ? 403 : 400, publicError.toJSON());
        }
    });
    return {
        async start() {
            await new Promise((resolve, reject) => {
                server.once("error", reject);
                server.listen(options.port, options.host, () => resolve());
            });
            const address = server.address();
            if (!address || typeof address === "string")
                throw new Error("HTTP server address unavailable");
            activePort = address.port;
            return { host: options.host, port: address.port };
        },
        async stop() {
            unsubscribe();
            for (const client of sseClients)
                client.end();
            await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
        },
    };
}
//# sourceMappingURL=http-server.js.map