import { BridgeError } from "../errors.js";
export function validateRequestOrigin(input) {
    const allowedHosts = new Set([`127.0.0.1:${input.port}`, `localhost:${input.port}`]);
    if (!input.host || !allowedHosts.has(input.host.toLowerCase())) {
        throw new BridgeError("HOST_NOT_ALLOWED", "Host is not allowed");
    }
    if (input.origin) {
        const allowedOrigins = new Set([
            `http://127.0.0.1:${input.port}`,
            `http://localhost:${input.port}`,
        ]);
        if (!allowedOrigins.has(input.origin.toLowerCase())) {
            throw new BridgeError("HOST_NOT_ALLOWED", "Origin is not allowed");
        }
    }
}
export function parseCookies(value) {
    if (!value)
        return {};
    return Object.fromEntries(value.split(";").map((item) => {
        const [name, ...rest] = item.trim().split("=");
        return [name, decodeURIComponent(rest.join("="))];
    }));
}
//# sourceMappingURL=security.js.map