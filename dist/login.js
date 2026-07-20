import qrcode from "qrcode-terminal";
import { rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ILinkClient, validateBaseUrl } from "./api-client.js";
import { BridgeError } from "./errors.js";
export class WeixinLoginApi {
    baseUrl = "https://ilinkai.weixin.qq.com";
    client = new ILinkClient({ baseUrl: this.baseUrl });
    async getQr() {
        return this.client.post("ilink/bot/get_bot_qrcode?bot_type=3", { local_token_list: [] }, 15_000, false);
    }
    async getQrStatus(qrcode) {
        return this.client.get(`ilink/bot/get_qrcode_status?qrcode=${encodeURIComponent(qrcode)}`, 40_000);
    }
    redirect(baseUrl) {
        this.baseUrl = validateBaseUrl(baseUrl).toString();
        this.client = new ILinkClient({ baseUrl: this.baseUrl });
    }
}
export function loginQrPath() {
    return path.join(os.tmpdir(), "CodexWeixinBridge-login-qr.txt");
}
export async function clearLoginQr() {
    await rm(loginQrPath(), { force: true });
}
export async function showQrCode(value) {
    await writeFile(loginQrPath(), value, { encoding: "utf8", mode: 0o600 });
    await new Promise((resolve) => {
        qrcode.generate(value, { small: true }, (rendered) => {
            process.stderr.write(`${rendered}\n`);
            process.stderr.write(`二维码内容：${value}\n`);
            resolve();
        });
    });
}
export async function login(options) {
    const qr = await options.api.getQr();
    if (!qr.qrcode || !qr.qrcode_img_content) {
        throw new BridgeError("API_ERROR", "Weixin API did not return a QR code");
    }
    await options.showQr(qr.qrcode_img_content);
    const deadline = Date.now() + (options.timeoutMs ?? 5 * 60_000);
    while (Date.now() < deadline) {
        const status = await options.api.getQrStatus(qr.qrcode);
        switch (status.status) {
            case "wait":
            case "scaned":
                await options.sleep(500);
                continue;
            case "scaned_but_redirect": {
                const redirectHost = status.redirect_host;
                if (!redirectHost || !options.api.redirect) {
                    throw new BridgeError("API_ERROR", "Weixin login redirect is invalid");
                }
                options.api.redirect(`https://${redirectHost}`);
                continue;
            }
            case "need_verifycode":
            case "verify_code_blocked":
                throw new BridgeError("API_ERROR", "This Weixin login requires a verification code, which is not supported yet");
            case "expired":
                throw new BridgeError("API_ERROR", "Weixin login QR code has expired");
            case "binded_redirect":
                throw new BridgeError("API_ERROR", "This Weixin account is already bound elsewhere");
            case "confirmed": {
                if (!status.ilink_bot_id || !status.bot_token) {
                    throw new BridgeError("API_ERROR", "Weixin login confirmation is incomplete");
                }
                const baseUrl = validateBaseUrl(status.baseurl || "https://ilinkai.weixin.qq.com").toString().replace(/\/$/, "");
                return { id: status.ilink_bot_id, token: status.bot_token, baseUrl };
            }
            default:
                throw new BridgeError("API_ERROR", "Weixin login returned an unknown status");
        }
    }
    throw new BridgeError("API_ERROR", "Weixin login timed out");
}
//# sourceMappingURL=login.js.map