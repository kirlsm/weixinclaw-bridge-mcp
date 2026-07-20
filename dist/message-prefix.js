import { BridgeError } from "./errors.js";
export function normalizeProjectName(value) {
    const name = value?.trim() ?? "";
    if (name.length < 1 ||
        name.length > 40 ||
        /[\[\]\r\n]/u.test(name) ||
        /[\u0000-\u001f\u007f]/u.test(name)) {
        throw new BridgeError("INVALID_ARGUMENT", "Project name must be 1-40 characters and cannot contain brackets or control characters");
    }
    return name;
}
export function prefixMessage(projectName, content) {
    const name = normalizeProjectName(projectName);
    const prefix = `[${name}]`;
    const text = content.trim();
    if (!text)
        return prefix;
    return text.startsWith(prefix) ? text : `${prefix} ${text}`;
}
//# sourceMappingURL=message-prefix.js.map