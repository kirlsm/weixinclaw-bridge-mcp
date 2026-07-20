import type { BridgeState, SessionState } from "./secure-state.js";
export declare function sessionIdForUser(userId: string): string;
export declare function listSessions(state: BridgeState): {
    id: string;
    lastMessageAt: number;
    isDefault: boolean;
    hasContextToken: boolean;
}[];
export declare function setDefaultSession(state: BridgeState, sessionId: string): BridgeState;
export declare function upsertSession(state: BridgeState, input: {
    userId: string;
    contextToken?: string;
    lastMessageAt: number;
}): {
    state: BridgeState;
    session: SessionState;
};
