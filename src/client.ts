import * as net from "net";
import { encodeClientFrame } from "./server/util/frame-util";

const PORT = 8080;
const HOST = "0.0.0.0";

const socket = net.createConnection(PORT, HOST, () => {
    console.log("サーバーと接続したよ");

    // 2つの目的: 相手がwebsocketを知っているのか確かめる, サーバーはSec-Socket-Acceptを返す
    // キャッシュをさせない: キャッシュが返らないように毎回違うキーを入れる
    const fakeClientKey = "dGhlIHNhbXBsZSBub25jZQ=="; // 仕様書の例にある有名な固定値

    const handshareRequest = [
        "GET /chat HTTP/1.1",
        `Host: ${HOST}:${PORT}`,
        `Upgrade: websocket`,
        `Connection: Upgrade`,
        `Sec-WebSocket-Key: ${fakeClientKey}`,
        `Sec-WebSocket-Version: 13`,
        "\r\n"
    ].join("\r\n");


    socket.write(handshareRequest); // negotiate
    console.log("ハンドシェイクを要求しました");
});

socket.on("data", (data) => {
    const resopnseText = data.toString();
    console.log("サーバーから何かを受信した");
    console.log(resopnseText);

    if (resopnseText.includes("101 Switching Protocols")) {
        console.log("交渉成立, websocket接続を確立した");
        console.log("3秒後になんか送る：バイナリフレーム");

        setTimeout(() => {
            const message = "hello";
            const biinaryFrame = encodeClientFrame(message);
            console.log("バイナリフレームはこんな感じ:", biinaryFrame);
            socket.write(biinaryFrame);
        }, 3000);
    }
});
