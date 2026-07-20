export type ApiResponse = {
    ret?: number;
    errcode?: number;
    errmsg?: string;
};
export type MessageItem = {
    type: number;
    text_item?: {
        text?: string;
    };
    image_item?: {
        media?: CdnMedia;
        aeskey?: string;
        mid_size?: number;
    };
    file_item?: {
        media?: CdnMedia;
        file_name?: string;
        md5?: string;
        len?: string;
    };
};
export type CdnMedia = {
    encrypt_query_param?: string;
    aes_key?: string;
    encrypt_type?: number;
    full_url?: string;
};
export type WeixinMessage = {
    message_id?: number | string;
    from_user_id?: string;
    context_token?: string;
    create_time_ms?: number;
    item_list?: MessageItem[];
};
export type GetUpdatesResponse = ApiResponse & {
    msgs?: WeixinMessage[];
    get_updates_buf?: string;
    longpolling_timeout_ms?: number;
};
export type QrCodeResponse = ApiResponse & {
    qrcode: string;
    qrcode_img_content: string;
};
export type QrStatusResponse = ApiResponse & {
    status?: string;
    bot_token?: string;
    ilink_bot_id?: string;
    ilink_user_id?: string;
    baseurl?: string;
};
export type SendMessageRequest = {
    msg: {
        from_user_id: string;
        to_user_id: string;
        client_id: string;
        message_type: number;
        message_state: number;
        item_list: MessageItem[];
        context_token: string;
    };
};
