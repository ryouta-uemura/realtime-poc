// とりあえずbinary frameの実装に専念

import * as net from "net";

const PORT = 3000;
// prior knowledge: すでにサーバーが
// preface: stream magic

// HTTPSではなくて、TLSを使用したALPNが使用できない場合
// クライアントが自分がhttp2であることを主張するときに使うらしいよ (http2対応であるとの前提（自社ネットワーク内のサービス間通信とか？）の上で、送りつけてくる)
const HTTP2_PREFACE = Buffer.from("PPI * HTTP/2.0\r\n\r\nnSM\r\n\r\n");

/**
 * HTTP/2の生バイナリフレームを組み立てる
 */
function createHttp2Frame(type:number, flags: number, streamId: number, payload: Buffer) {
    const header = Buffer.alloc(9); // 固定で9bytesのヘッダーを持つ

    header.writeUIntBE(payload.length, 0, 3);  // 1. Length バッファのサイズだね、24bit = 16MBまでかな
    header.writeUInt8(type, 3); // type 8 bit // headersフレーム 0x01, dataフレーム 0x00, 分離して送信できる
    header.writeUInt8(flags, 4);  // flags 8 bit
    header.writeUInt8(streamId & 0x7fffffff, 5); // Stream ID (最上位のビットは0で 0~2^31-1まで)、🧐🧐🧐なんだこの特殊な形式は！？

    return Buffer.concat([header, payload])
}

/**
 * 生バイナリフレームをパースする関数
 */

function parseHttp2Frame(buffer: Buffer): { type: number, flags: number, streamId: number, payload: Buffer, nextOffset: number} | null {
    if (buffer.length < 9) return null; // ヘッダー分のサイズに満たないのでおかしい

    // BEはビッグエンディアン, CPU内部のLEへ, BEから変換する （ネットワークの中はBEで統一されている）
    const length = buffer.readUintBE(0, 3); // read 3 bytes
    if (buffer.length < 9 + length) return null; // まだペイロードが完全に届ききっていない
    
    const type = buffer.readUint8(3);
    const flags = buffer.readUint8(4);
    const streamId = buffer.readUint32BE(5) & 0x7fffffff;
    const payload = buffer.subarray(9, 9 + length);

    return { type, flags, streamId, payload, nextOffset: 9+length};
}



// HTTP/2として振る舞うサーバー
const server = net.createServer((socket) => {
    console.log("TCP socket connection created");

    let isPrefaceRead = false;
    let buffer = Buffer.alloc(0);

    socket.on("data", (chunk) => {
        buffer = Buffer.concat([buffer, chunk as NonSharedBuffer]);

        if (!isPrefaceRead) {
            const clientPreface = buffer.subarray(0, HTTP2_PREFACE.length);
            if (clientPreface.equals(HTTP2_PREFACE)) {
                console.log("クライアントからの接続prefaceを確認した!");
                isPrefaceRead = true;
                buffer = buffer.subarray(HTTP2_PREFACE.length);
            } else {
                console.log("preface is wrong, http2を始められない"); // 実際の実装でもここで終わっちゃうの？
                socket.end();
                return;
            }
        } else {
            return; // prefaceが届くまで何もしない
        }

        // プレフェス確認後、HTTP/2.0バッファを読む
        const frame = parseHttp2Frame(buffer);
        if (frame) {
            console.log(`フレーム受信 -> Type: 0x${frame.type.toString(16)}, Flags: 0x${frame.flags.toString(16)}, StreamID: ${frame.streamId}`);
            if (frame.type === 0x04) {
                console.log("[SERVER]クライアントから初期設定SETTINGSフレームを受け取った");

                const serverSettings = createHttp2Frame(0x04, 0x00, 0, Buffer.alloc(0));
                socket.write(serverSettings);
                
                console.log("[server] サーバーのSETTINGSを送信した");

                const serverAck = createHttp2Frame(0x04, 0x01, 0, Buffer.alloc(0)); // ACKを立てる
                socket.write(serverAck);
                console.log("[server] SETTINGSのACKを返した");
            }
            buffer = buffer.subarray(frame.nextOffset);
        }
    })
});

server.listen(PORT, ()=> {
    console.log("http/2 server, listening...");

    // send packet with http2 binary framing
    const client = net.createConnection({port: PORT}, ()=>{
        console.log("http/2バイナリーを流す");

        client.write(HTTP2_PREFACE); // まずはプレフェス、魔法のバイナリー

        // type: 0x04 = SETTINGS
        const clientSettingsFrame = createHttp2Frame(0x04, 0x00, 0, Buffer.alloc(0));
        client.write(clientSettingsFrame);
        console.log("[client] 接続プレフェスとsettingsフレームを発射した");
    });

    let clientBuffer = Buffer.alloc(0);
    client.on("data", (chunk) => {
        clientBuffer = Buffer.concat([clientBuffer, chunk as NonSharedBuffer]); // chunkはstringもあり得て、stringにはconcatできないみたいな感じで怒られるのでasでアサーション

        const frame = parseHttp2Frame(clientBuffer);
        if (frame) {
            console.log(`[client]サーバーからの応答 type: 0x${frame.type.toString(16)}, Flags: ${frame.flags.toString(16)}, streamId: ${frame.streamId}`);
            if (frame.type === 0x04 && (frame.flags & 0x01)) {
                console.log("🎉🎉🎉サーバーくんがALPNなしに、Magic Byteを読んでHTTP/2.0に対応した, ACKを返した");
                client.end();
                server.close();
            }
            clientBuffer = clientBuffer.subarray(frame.nextOffset);
        } else {
            console.log("buffer is not long enough to parse");
        }
        
    });
})