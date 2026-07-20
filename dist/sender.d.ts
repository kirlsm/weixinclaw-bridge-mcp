import type { SendMessageRequest } from "./protocol.js";
import type { BridgeState, SecureStateStore, SessionState } from "./secure-state.js";
export declare function buildTextRequest(input: {
    to: string;
    contextToken: string;
    text: string;
    clientId: string;
}): SendMessageRequest;
export declare function resolveTargetSession(state: BridgeState, requestedSessionId?: string): SessionState;
export declare function sendText(store: SecureStateStore, text: string, requestedSessionId?: string): Promise<{
    messageId: string;
    sessionId: string;
}>;
