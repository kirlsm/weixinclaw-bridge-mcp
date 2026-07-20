export type BridgeErrorCode = "INVALID_ARGUMENT" | "NOT_LOGGED_IN" | "TOKEN_EXPIRED" | "NO_SESSION" | "NO_CONTEXT_TOKEN" | "NETWORK_ERROR" | "API_ERROR" | "STATE_CORRUPT" | "HOST_NOT_ALLOWED" | "INTERNAL_ERROR";
export declare class BridgeError extends Error {
    readonly code: BridgeErrorCode;
    constructor(code: BridgeErrorCode, message: string, cause?: unknown);
    toJSON(): {
        ok: false;
        error: BridgeErrorCode;
        message: string;
    };
}
