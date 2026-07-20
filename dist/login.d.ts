import type { AccountState } from "./secure-state.js";
import type { QrCodeResponse, QrStatusResponse } from "./protocol.js";
export type LoginApi = {
    getQr(): Promise<QrCodeResponse>;
    getQrStatus(qrcode: string): Promise<QrStatusResponse>;
    redirect?(baseUrl: string): void;
};
export declare class WeixinLoginApi implements LoginApi {
    private baseUrl;
    private client;
    getQr(): Promise<QrCodeResponse>;
    getQrStatus(qrcode: string): Promise<QrStatusResponse>;
    redirect(baseUrl: string): void;
}
export declare function loginQrPath(): string;
export declare function clearLoginQr(): Promise<void>;
export declare function showQrCode(value: string): Promise<void>;
export declare function login(options: {
    api: LoginApi;
    showQr: (value: string) => Promise<void>;
    sleep: (milliseconds: number) => Promise<void>;
    timeoutMs?: number;
}): Promise<AccountState>;
