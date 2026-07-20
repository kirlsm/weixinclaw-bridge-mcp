import crypto from "node:crypto";
export class MessageCipher {
    key;
    constructor(key) {
        this.key = key;
        if (key.length !== 32)
            throw new Error("Message encryption key must be 32 bytes");
    }
    encrypt(plainText) {
        const nonce = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv("aes-256-gcm", this.key, nonce);
        const ciphertext = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
        return {
            ciphertext: ciphertext.toString("base64"),
            nonce: nonce.toString("base64"),
            tag: cipher.getAuthTag().toString("base64"),
        };
    }
    decrypt(value) {
        const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, Buffer.from(value.nonce, "base64"));
        decipher.setAuthTag(Buffer.from(value.tag, "base64"));
        return Buffer.concat([
            decipher.update(Buffer.from(value.ciphertext, "base64")),
            decipher.final(),
        ]).toString("utf8");
    }
}
//# sourceMappingURL=message-crypto.js.map