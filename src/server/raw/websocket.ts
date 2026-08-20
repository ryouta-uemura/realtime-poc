// honoすら使わないよ

import * as net from "net";
import { generateAcceptKey } from "../util/crypto-util";
import { decodeClientFrame } from "../util/frame-util";

const PORT = 8080;

// 🔥🔥🔥 なぜエンコード・デコードする必要があるか？ 🔥🔥🔥
// →→ websocketを理解していないルータとかの中間者に勝手にキャッシュされないため
// XORしたらゴミデータになるから、HTTP GETとかとしては勘違いされなくなる

// IPCかTCPのためのソケットを作る (IPCって, inter process communication???)
const server = net.createServer((socket) => {
    console.log("サーバー: クライアントがTCPソケットに接続してきた");
    let isUpgradeDone = false;

    socket.on("data", (data) => {
        if (!isUpgradeDone) {
            const requestText = data.toString();
    
            if (requestText.includes("Upgrade: websocket")) {
                console.log("クライアントがWebsocketへのupgradeを要求している");
                console.log(requestText);
    
                // クライアントから送られてきた Sec-WebSocket-Keyというフィールドを取り出す
                const keyMatch = requestText.match(/Sec-WebSocket-Key: (.+)\r\n/);
                if (!keyMatch) {
                    console.log("キーが見当たらなかった, それではwebsocketへ移行できない");
                    return;
                };
                const clientKey = keyMatch[1].trim();
    
                // 返答用のkeyを作る
                const acceptKey = generateAcceptKey(clientKey);
                
                // RFCの通り
                // https://datatracker.ietf.org/doc/html/rfc6455
                const responseHeaders = [
                    "HTTP/1.1 101 Switching Protocols",
                    "Upgrade: websocket",
                    "Connection: Upgrade",
                    `Sec-WebSocket-Accept: ${acceptKey}`,
                    "\r\n"
                ].join("\r\n");
    
                socket.write(responseHeaders);
                isUpgradeDone = true;
                console.log("101応答を返してあげた, ここからwebsocketで通信できるよ");
            }
            return;
        }

        console.log("websocketで通信中のソケットになんかきた -> (バイナリ)", data);
        const message = decodeClientFrame(data as NonSharedBuffer);
        console.log("パース結果:", message);
    });

    socket.on("end", () => console.log("接続が切れた"));
})

server.listen(PORT, ()=>{
    console.log("TCP server running on port:", PORT);
})