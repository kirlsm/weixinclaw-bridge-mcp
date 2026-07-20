import type { ApiResponse } from "./protocol.js";
export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
export declare function validateBaseUrl(value: string): URL;
export declare class ILinkClient {
    private readonly baseUrl;
    private readonly token?;
    private readonly fetchFn;
    constructor(options: {
        baseUrl: string;
        token?: string;
        fetchFn?: FetchLike;
    });
    get<T extends ApiResponse>(endpoint: string, timeoutMs?: number): Promise<T>;
    post<T extends ApiResponse>(endpoint: string, body: unknown, timeoutMs?: number, includeBaseInfo?: boolean): Promise<T>;
    private request;
}
