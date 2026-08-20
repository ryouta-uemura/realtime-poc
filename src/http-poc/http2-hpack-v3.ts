// ここでの主な対象はHPACK, headerの圧縮技術に関してとする
// SPDYのdeflateの失敗 (CRIMEのような攻撃への脆弱性)

// 3つの合わせ技となっている🧩🧩🧩
// 1.Static Table
// 2. dynamic table
// 3. huffman 符号化
// テーブルの表現としては、最初の1bitを1にして、その他 7 bitで128行のヘッダやpath, status code を表現できる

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
    header.writeUInt32BE(streamId & 0x7fffffff, 5); // Stream ID (最上位のビットは0で 0~2^31-1まで)、🧐🧐🧐なんだこの特殊な形式は！？
    // 最上位の1bitはreservedである, またsignedの負の数と勘違いされないためという意味もあるらしい.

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

    let buffer = Buffer.alloc(0);

    socket.on("data", (chunk) => {
        buffer = Buffer.concat([buffer, chunk as NonSharedBuffer]);
        let isPrefaceRead = false;

        // プレフェス確認後、HTTP/2.0バッファを読む
        if (!isPrefaceRead && buffer.length >= HTTP2_PREFACE.length) {
            isPrefaceRead = true;
            buffer = buffer.subarray(HTTP2_PREFACE.length);
            // サーバーからSETTINGSとSETTINGS ACKを一発で送る
            socket.write(createHttp2Frame(0x04, 0x00, 0, Buffer.alloc(0)));
            socket.write(createHttp2Frame(0x04, 0x01, 0, Buffer.alloc(0)));
        }
        
        while (true) {
            const frame = parseHttp2Frame(buffer);
            if (!frame) break;

            
            console.log(`[SERVER] 📥 受信 -> Type: ${frame.type === 0x01 ? 'HEADERS(0x01)' : 'DATA(0x00)'}, StreamID: ${frame.streamId}, 内容: ${frame.payload.toString()}`);

            if (frame.type === 0x01) { // header frame, すなわち GETなどのリクエストを含む
                const path = frame.payload.toString();
                const targetStreamId = frame.streamId;

                // 少しトリッキーなことをしている, やっていることの大枠はGET Request Headerに対するレスポンスの構築である
                // targetのstreamId( <=> request path)によって、サーバーのレスポンス構築時間が違うことを示している
                // HTTP/1.1のrequest pipelineのようなことをしているのに、リクエスト単位のHoLBが起きていないことのデモである
                // (依然として, packet単位のHoLBは, TCPのため存在する)
                setTimeout(()=>{
                    console.log(`[server] ストリーム${targetStreamId}のレスポンス準備が完了🥘🥘🥘。レスポンスを発射🔫🔫🔫`)
                    
                    const resHeaders = createHttp2Frame(0x01, 0x04, targetStreamId, Buffer.from(":status: 200 OK")); // 0x04フラグは, headerの最後を示す
                    socket.write(resHeaders);

                    const bodyText = targetStreamId === 1 ? "HTMLのデータだよ" : "タイルのバイナリだよ";
                    const resData = createHttp2Frame(0x00, 0x01, targetStreamId, Buffer.from(bodyText)); // 0x01フラグは, そのIDのストリームの最後のフレームを示す
                    socket.write(resData);
                }, targetStreamId === 1? 100: 10); // 先にリクエストされたページ(id=1)は遅い時間がかかるようにする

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
        console.log("[client] 1本のソケットに2つの異なるリクエストを流し込む🚀🚀🚀");

        // 📝📝📝 クライアントのストリームは奇数番号
        const req1 = createHttp2Frame(0x01, 0x04, 1, Buffer.from("GET /index.html"));
        const req3 = createHttp2Frame(0x01, 0x04, 3, Buffer.from("GET /tile.png"));

        console.log("[client] streamId 1と3のGET REQを送ったぞ〜")

        client.write(Buffer.concat([req1, req3]));
    });


    let responseCount = 0;
    let clientBuffer = Buffer.alloc(0);
    client.on("data", (chunk) => {
        clientBuffer = Buffer.concat([clientBuffer, chunk as NonSharedBuffer]); // chunkはstringもあり得て、stringにはconcatできないみたいな感じで怒られるのでasでアサーション

        while (true) {
            const frame = parseHttp2Frame(clientBuffer);
            if (!frame) break;

            if (frame.type !== 0x04) { // 今はSETTINGS frameは無視する
                console.log(`[client] サーバーから応答が到着 -> streamId: ${frame.streamId}, Type: ${frame.type===0x01 ? "HEADERS" : "DATA"}, 中身: ${frame.payload.toString("utf-8")}`); 
                // buffer.toString()の引数はencoding、デフォルトはutf-8っぽい、asciiとかにすると変な感じになる, テキトーにutf16leとかにすると文字化けが起こる
                
                if (frame.flags === 0x01) { // end of stream
                    responseCount += 1;
                    if (responseCount >= 2) {
                        client.end();
                        server.close();
                    }
                }
            }

            clientBuffer = clientBuffer.subarray(frame.nextOffset);
        }
    });
})
