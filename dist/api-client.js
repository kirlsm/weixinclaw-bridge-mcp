import crypto from "node:crypto";
import { BridgeError } from "./errors.js";
const DEFAULT_TIMEOUT_MS = 15_000;
export function validateBaseUrl(value) {
    let url;
    try {
        url = new URL(value);
    }
    catch (error) {
        throw new BridgeError("HOST_NOT_ALLOWED", "API base URL is invalid", error);
    }
    if (url.protocol !== "https:") {
        throw new BridgeError("HOST_NOT_ALLOWED", "API base URL must use HTTPS");
    }
    const hostname = url.hostname.toLowerCase();
    if (hostname !== "ilinkai.weixin.qq.com" && !hostname.endsWith(".weixin.qq.com")) {
        throw new BridgeError("HOST_NOT_ALLOWED", "API host is not allowed");
    }
    if (url.port) {
        throw new BridgeError("HOST_NOT_ALLOWED", "API base URL must not specify a port");
    }
    url.pathname = url.pathname.replace(/\/+$/, "");
    return url;
}
function randomWechatUin() {
    const value = crypto.randomBytes(4).readUInt32BE(0);
    return Buffer.from(String(value), "utf8").toString("base64");
}
function withBaseInfo(body) {
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
        return body;
    }
    return {
        ...body,
        base_info: {
            channel_version: "0.1.0",
            bot_agent: "CodexWeixinBridge/0.1.0",
        },
    };
}
export class ILinkClient {
    baseUrl;
    token;
    fetchFn;
    constructor(options) {
        this.baseUrl = validateBaseUrl(options.baseUrl);
        this.token = options.token?.trim() || undefined;
        this.fetchFn = options.fetchFn ?? fetch;
    }
    async get(endpoint, timeoutMs = DEFAULT_TIMEOUT_MS) {
        return this.request("GET", endpoint, undefined, timeoutMs);
    }
    async post(endpoint, body, timeoutMs = DEFAULT_TIMEOUT_MS, includeBaseInfo = true) {
        return this.request("POST", endpoint, includeBaseInfo ? withBaseInfo(body) : body, timeoutMs);
    }
    async request(method, endpoint, body, timeoutMs) {
        const url = new URL(endpoint.replace(/^\/+/, ""), this.baseUrl);
        const headers = new Headers({
            "iLink-App-Id": "bot",
            "iLink-App-ClientVersion": "132102",
            "X-WECHAT-UIN": randomWechatUin(),
        });
        if (method === "POST") {
            headers.set("Content-Type", "application/json");
            headers.set("AuthorizationType", "ilink_bot_token");
        }
        if (this.token) {
            headers.set("Authorization", `Bearer ${this.token}`);
        }
        let response;
        try {
            response = await this.fetchFn(url, {
                method,
                headers,
                body: method === "POST" ? JSON.stringify(body) : undefined,
                signal: AbortSignal.timeout(timeoutMs),
            });
        }
        catch (error) {
            throw new BridgeError("NETWORK_ERROR", "Unable to reach the Weixin API", error);
        }
        if (!response.ok) {
            throw new BridgeError("API_ERROR", `Weixin API returned HTTP ${response.status}`);
        }
        let result;
        try {
            result = (await response.json());
        }
        catch (error) {
            throw new BridgeError("API_ERROR", "Weixin API returned invalid JSON", error);
        }
        const code = result.errcode ?? result.ret ?? 0;
        if (code === -14) {
            throw new BridgeError("TOKEN_EXPIRED", "Weixin login has expired");
        }
        if (code !== 0) {
            throw new BridgeError("API_ERROR", `Weixin API returned error ${code}`);
        }
        return result;
    }
}
//# sourceMappingURL=api-client.js.map