import crypto from "node:crypto";
import { ILinkClient } from "./api-client.js";
import { BridgeError } from "./errors.js";
export function buildTextRequest(input) {
    return {
        msg: {
            from_user_id: "",
            to_user_id: input.to,
            client_id: input.clientId,
            message_type: 2,
            message_state: 2,
            item_list: [{ type: 1, text_item: { text: input.text } }],
            context_token: input.contextToken,
        },
    };
}
export function resolveTargetSession(state, requestedSessionId) {
    const ids = Object.keys(state.sessions);
    const id = requestedSessionId || state.defaultSessionId || (ids.length === 1 ? ids[0] : undefined);
    if (!id || !state.sessions[id]) {
        throw new BridgeError("NO_SESSION", "No bound Weixin session was selected");
    }
    const session = state.sessions[id];
    if (!session.contextToken) {
        throw new BridgeError("NO_CONTEXT_TOKEN", "The selected session has no context token");
    }
    return session;
}
export async function sendText(store, text, requestedSessionId) {
    if (!text.trim())
        throw new BridgeError("INVALID_ARGUMENT", "Message text must not be blank");
    const state = await store.load();
    if (!state.account)
        throw new BridgeError("NOT_LOGGED_IN", "Weixin is not logged in");
    const session = resolveTargetSession(state, requestedSessionId);
    const messageId = `weixin-bridge-${crypto.randomUUID()}`;
    const client = new ILinkClient({ baseUrl: state.account.baseUrl, token: state.account.token });
    await client.post("ilink/bot/sendmessage", buildTextRequest({
        to: session.userId,
        contextToken: session.contextToken,
        text,
        clientId: messageId,
    }));
    return { messageId, sessionId: session.id };
}
//# sourceMappingURL=sender.js.map