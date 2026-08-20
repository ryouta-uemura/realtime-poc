/**
 * 生の文字列をクライアント返信用の「マスク済みWebSocketフレーム」に変換する
 */

export function encodeClientFrame(text: string): Buffer {
    // テキストを含んだ新しいバッファを作るらしい
    // ヒープ領域に配置だよね？
    const payload = Buffer.from(text); 
    const payloadLength = payload.length;

    if (payloadLength > 125) throw new Error("125文字以下のテキストに対応しています");

    // 1byte (FIN + Opcode) 1Byte: (MASK+Length) + 4bytes (MaskKey) + Data
    const frame = Buffer.alloc(2 + 4 + payloadLength);

    // 📝📝📝 : WebSocketでは送りたいデータに、たかだか2~10bytesくらいのフレームを付与すれば送受信できる, すごい！😊😊😊
    // FIN: 1 or 0, 最後のデータかどうか、今回は単発で送るだけだから1だね
    // Opcode:　4bitの識別番号, テキストだよ、バイナリだよ、終わりだよ、Ping/Pongだよ
    // RSV: reservation あるあるやなぁ...
    // Mask:  
    // MaskBit:
    frame[0] = 0x81; // FIN(1).+ RSV(000) + Opcode(0001: テキスト) = 1000001 = 0x81 💡これが1バイト
    frame[1] = 0x80 | payloadLength; // Maskフラグ(1) + PayloadLength (101) = 10000000 | 101 = 10000101 = 0x85 💡 1byte

    const maskKey = [1,2,3,4] // 4バイトの数、本来はランダムらしい
    frame[2] = maskKey[0];
    frame[3] = maskKey[1];
    frame[4] = maskKey[2];
    frame[5] = maskKey[3];

    for (let i = 0; i< payloadLength; i++) {
        frame[i + 6] = payload[i] ^ maskKey[i % 4];
    }

    return frame;
}

/**
 * サーバーに届いたバイナリフレームを解析して、マスクを解除して生の文字列を取り出す
 */
export function decodeClientFrame(buffer: Buffer): string {
    const opcode = buffer[0] & 0x0f; // 最初の1byte目の下4bitだね, 最大16種類までか
    if (opcode == 0x08) {
        return "切断要求を受信した";
    }

    const payloadLength = buffer[1] & 0x7f;
    const maskKey = [buffer[2], buffer[3], buffer[4], buffer[5]];

    const maskedPayload = buffer.subarray(6, 6 + payloadLength);
    const decryptedPayload = Buffer.alloc(payloadLength);

    // もう一度Xorすることで復元
    for (let i=0; i<payloadLength; i++) {
        decryptedPayload[i] = maskedPayload[i] ^ maskKey[i % 4];
    }

    return decryptedPayload.toString("utf-8");
}

