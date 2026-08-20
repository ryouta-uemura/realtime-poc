import { createHash } from "crypto";

// 仕様書(RFC 6455)で厳密に定められている、世界共通の魔法の文字列（GUID）
const WEBSOCKET_MAGIC_STRING = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

export function generateAcceptKey(clientKey: string): string {
    const concatenated = clientKey + WEBSOCKET_MAGIC_STRING;
    // sha1 hash -> base64 encode
    return createHash("sha1").update(concatenated).digest("base64");
}
