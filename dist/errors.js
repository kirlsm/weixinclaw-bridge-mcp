export class BridgeError extends Error {
    code;
    constructor(code, message, cause) {
        super(message, cause === undefined ? undefined : { cause });
        this.code = code;
        this.name = "BridgeError";
    }
    toJSON() {
        return {
            ok: false,
            error: this.code,
            message: this.message,
        };
    }
}
//# sourceMappingURL=errors.js.map