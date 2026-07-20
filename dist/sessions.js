import crypto from "node:crypto";
export function sessionIdForUser(userId) {
    const digest = crypto.createHash("sha256").update(userId, "utf8").digest("hex");
    return `s_${digest.slice(0, 8)}`;
}
export function listSessions(state) {
    return Object.values(state.sessions)
        .sort((a, b) => b.lastMessageAt - a.lastMessageAt)
        .map((session) => ({
        id: session.id,
        lastMessageAt: session.lastMessageAt,
        isDefault: session.id === state.defaultSessionId,
        hasContextToken: Boolean(session.contextToken),
    }));
}
export function setDefaultSession(state, sessionId) {
    if (!state.sessions[sessionId])
        return state;
    return { ...state, defaultSessionId: sessionId };
}
export function upsertSession(state, input) {
    const id = sessionIdForUser(input.userId);
    const previous = state.sessions[id];
    const session = {
        id,
        userId: input.userId,
        contextToken: input.contextToken || previous?.contextToken,
        lastMessageAt: input.lastMessageAt,
    };
    return {
        state: { ...state, sessions: { ...state.sessions, [id]: session } },
        session,
    };
}
//# sourceMappingURL=sessions.js.map