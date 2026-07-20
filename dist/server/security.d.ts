export declare function validateRequestOrigin(input: {
    host?: string;
    origin?: string;
    port: number;
}): void;
export declare function parseCookies(value: string | undefined): Record<string, string>;
