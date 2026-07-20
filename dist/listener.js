import { ILinkClient } from "./api-client.js";
import { BridgeError } from "./errors.js";
import { upsertSession } from "./sessions.js";
export function applyUpdates(original, response) {
    let state = {
        ...original,
        syncBuf: response.get_updates_buf ?? original.syncBuf,
    };
    const sessionIds = [];
    for (const message of response.msgs ?? []) {
        const userId = message.from_user_id?.trim();
        if (!userId)
            continue;
        const result = upsertSession(state, {
            userId,
            contextToken: message.context_token,
            lastMessageAt: message.create_time_ms ?? Date.now(),
        });
        state = result.state;
        if (!sessionIds.includes(result.session.id))
            sessionIds.push(result.session.id);
    }
    return { state, sessionIds };
}
async function pollOnceWithClient(store, client) {
    const state = await store.load();
    if (!state.account)
        throw new BridgeError("NOT_LOGGED_IN", "Weixin is not logged in");
    const response = (await client.post("ilink/bot/getupdates", { get_updates_buf: state.syncBuf }, 40_000));
    const result = applyUpdates(state, response);
    await store.save(result.state);
    return result.sessionIds;
}
export async function listenOnceWithClient(store, client) {
    await client.post("ilink/bot/msg/notifystart", {});
    return pollOnceWithClient(store, client);
}
export async function listenOnce(store) {
    const state = await store.load();
    if (!state.account)
        throw new BridgeError("NOT_LOGGED_IN", "Weixin is not logged in");
    const client = new ILinkClient({ baseUrl: state.account.baseUrl, token: state.account.token });
    return listenOnceWithClient(store, client);
}
export async function listenContinuously(store, signal, onSessions) {
    const state = await store.load();
    if (!state.account)
        throw new BridgeError("NOT_LOGGED_IN", "Weixin is not logged in");
    const client = new ILinkClient({ baseUrl: state.account.baseUrl, token: state.account.token });
    await client.post("ilink/bot/msg/notifystart", {});
    try {
        while (!signal.aborted) {
            const sessionIds = await pollOnceWithClient(store, client);
            if (sessionIds.length)
                onSessions?.(sessionIds);
        }
    }
    finally {
        try {
            await client.post("ilink/bot/msg/notifystop", {});
        }
        catch {
            // Shutdown notification is best-effort.
        }
    }
}
//# sourceMappingURL=listener.js.map