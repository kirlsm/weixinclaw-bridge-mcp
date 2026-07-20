#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { type CallToolRequest, type ListResourcesRequest, type ListToolsRequest, type ReadResourceRequest } from "@modelcontextprotocol/sdk/types.js";
export type McpUpstream = {
    listTools(params?: ListToolsRequest["params"]): Promise<Awaited<ReturnType<Client["listTools"]>>>;
    callTool(params: CallToolRequest["params"]): Promise<Awaited<ReturnType<Client["callTool"]>>>;
    listResources(params?: ListResourcesRequest["params"]): Promise<Awaited<ReturnType<Client["listResources"]>>>;
    readResource(params: ReadResourceRequest["params"]): Promise<Awaited<ReturnType<Client["readResource"]>>>;
};
export declare function upstreamHeaders(env: NodeJS.ProcessEnv): Record<string, string>;
export declare function createStdioProxyServer(upstream: McpUpstream): Server;
export declare function runStdioProxy(env?: NodeJS.ProcessEnv): Promise<void>;
