export type EncryptedMessage = {
    ciphertext: string;
    nonce: string;
    tag: string;
};
export declare class MessageCipher {
    private readonly key;
    constructor(key: Buffer);
    encrypt(plainText: string): EncryptedMessage;
    decrypt(value: EncryptedMessage): string;
}
