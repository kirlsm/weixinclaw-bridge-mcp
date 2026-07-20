#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListResourcesRequestSchema, ListToolsRequestSchema, ReadResourceRequestSchema, } from "@modelcontextprotocol/sdk/types.js";
export function upstreamHeaders(env) {
    const token = env.WEIXIN_BRIDGE_MCP_TOKEN;
    if (!token)
        throw new Error("WEIXIN_BRIDGE_MCP_TOKEN is required");
    const headers = { Authorization: `Bearer ${token}` };
    if (env.WEIXIN_BRIDGE_PROJECT_NAME) {
        headers["X-Weixin-Bridge-Project"] = encodeURIComponent(env.WEIXIN_BRIDGE_PROJECT_NAME);
    }
    return headers;
}
export function createStdioProxyServer(upstream) {
    const server = new Server({ name: "weixin-bridge-stdio", version: "0.2.0" }, { capabilities: { tools: {}, resources: {} } });
    server.setRequestHandler(ListToolsRequestSchema, (request) => upstream.listTools(request.params));
    server.setRequestHandler(CallToolRequestSchema, (request) => upstream.callTool(request.params));
    server.setRequestHandler(ListResourcesRequestSchema, (request) => upstream.listResources(request.params));
    server.setRequestHandler(ReadResourceRequestSchema, (request) => upstream.readResource(request.params));
    return server;
}
export async function runStdioProxy(env = process.env) {
    const url = new URL(env.WEIXIN_BRIDGE_MCP_URL ?? "http://127.0.0.1:17890/mcp");
    const upstream = new Client({ name: "weixin-bridge-stdio-upstream", version: "0.2.0" });
    await upstream.connect(new StreamableHTTPClientTransport(url, {
        requestInit: { headers: upstreamHeaders(env) },
    }));
    const server = createStdioProxyServer(upstream);
    await server.connect(new StdioServerTransport());
}
if (process.argv[1]?.endsWith("stdio.js")) {
    runStdioProxy().catch((error) => {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
    });
}
//# sourceMappingURL=stdio.js.map