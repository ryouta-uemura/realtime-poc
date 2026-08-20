// import * as net from "net";
import * as tls from "tls";
import * as fs from "fs";
const MODE: "HTTP_1_0" | "HTTP_1_1" = "HTTP_1_0";
// const MODE: "HTTP_1_0" | "HTTP_1_1" = "HTTP_1_1";

const PORT = 3000;
let connectionCount = 0;

const options = {
    key: fs.readFileSync("key.pem"),
    cert: fs.readFileSync("cert.pem"),
}

const server = tls.createServer(options, async (socket) => {
    const currentConnId = ++connectionCount;
    // 東京-大阪間のRTTの20msほどの時間を追加する
    await new Promise(resolve => {setTimeout(resolve, 20)});

    console.log(`\n🔒 【TLS】新しい接続#${currentConnId} 生の暗号化ソケットが開通しました`);

    // socketが抽象化しすぎなんだよなぁ... 
    socket.on("data", async (data) => {
        const requestStr = data.toString();
        const firstLine = requestStr.split("\r\n")[0];
        if (!firstLine) return;

        const [method, urlPath] = firstLine.split(" ");
        console.log(` 接続#${currentConnId}リクエスト受信: ${method} ${urlPath}`);
        if (urlPath === "/" || urlPath === "/index.html") {
            const html = getHtmlPayload();
            sendResponse(socket, 200, "text/html", html, currentConnId);
        } else if (urlPath.startsWith("/tile")) {
            const tileData = `Tile Data [${urlPath.substring(1)}]`;
            // 実験としてあえて遅延を入れてみる
            // 意図: ブラウザがソケットの数を増やすかどうかみる
            // 1つのソケットを使いまわせるけども、追い越し禁止レーンなので
            // まずそもそもtileが5個の時は接続は2個, tileを10個にしたら3個になった(遅延なし)
            // coeff 100で 6個の接続を使うようになった
            // coeff 5以下とかだと, 4個の接続、ブラウザはかなり待ってくれないで並列化をしちゃうみたいだ
            //　⚠️⚠️⚠️ サーバー負荷をかけないように6個までになってる
            // 😎😎😎 ちなみに, HTTP1_0なら10個作るよ 🖐️🐮
            const coeff = 0; 
            await new Promise(resolve => setTimeout(resolve, Math.random() * coeff));

            sendResponse(socket, 200, "text/plain", tileData, currentConnId);
        } else {
            sendResponse(socket, 404, "text/plain", "Not Found", currentConnId);
        }
    });

    socket.on("end", ()=>{
        console.log(`${currentConnId}のTCP TLS接続が終わった`);
    });

    socket.on("error", (err) => {
        // handling
    });
});

function sendResponse(socket: tls.TLSSocket, status:number, contentType: string, body:string, connId:number) 
{
    const bodyBuffer = Buffer.from(body);
    const headers = [
        `HTTP/1.1 ${status} ${status === 200 ? "OK":"Not Found" }`,
        `Content-Type: ${contentType}; charset=utf-8`,
        `Content-Length: ${bodyBuffer.length}`
    ];

    if (MODE === "HTTP_1_0") {
        headers.push("Connection: close");
        const reseponse = headers.join("\r\n") + "\r\n\r\n";

        socket.write(Buffer.concat([Buffer.from(reseponse), bodyBuffer]), ()=>{
            console.log(` 接続${connId}HTTP1.0の仕様に従い、接続を切る`);
            socket.end();
        });
    } else {
        headers.push("Connection: keep-alive"); // ソケットを開けたままにする
        const response = headers.join("\r\n") + "\r\n\r\n";

        socket.write(Buffer.concat([Buffer.from(response), bodyBuffer]));
        console.log("HTTP/1.1 接続を維持する");
    }
}

server.listen(PORT,  ()=>{
    console.log(`現在のTCP(TLS) server モード: ${MODE}`)
});

// function getHtmlPayload() {
//   return `<!DOCTYPE html>
// <html>
// <head>
//   <meta charset="UTF-8">
//   <title>HTTP Version Sandbox</title>
// </head>
// <body style="background: #121212; color: #fff; font-family: sans-serif; padding: 20px;">
//   <h1>HTTP/1.0 vs HTTP/1.1 実験場</h1>
//   <p>現在のモード: <strong style="color: #ff00ff;">${MODE}</strong></p>
//   <div style="display: flex; gap: 10px; margin-top: 20px;">
//     <iframe src="/tile0" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile1" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile2" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile3" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile4" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile5" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile6" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile7" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile8" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//     <iframe src="/tile9" style="width:100px; height:100px; background:#1a1a2e; color:#fff; border:1px solid #333;"></iframe>
//   </div>
// </body>
// </html>`;
// }



function getHtmlPayload() {
  // 24枚のタイル（iframe）を爆速で同時生成するHTML
  let iframes = '';
  for (let i = 1; i <= 32; i++) {
    iframes += `<iframe src="/tile?id=${i}" style="width:80px; height:80px; background:#162447; color:#fff; border:1px solid #1f4068;"></iframe>\n`;
  }

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>HTTP/2 Multiplexing Sandbox</title>
</head>
<body style="background: #1a1a2e; color: #e4e4e4; font-family: sans-serif; padding: 20px;">
    <script>
    const startTime = performance.now();
    // ページ上のすべてのリソース（24枚のiframe）の読み込みが完全に終わったら発火するイベント
    window.addEventListener('load', () => {
        const endTime = performance.now();
        const duration = endTime - startTime;
        document.getElementById('timer-display').innerText = 
        "Total Load Time: "+ duration.toFixed(2) + "ms";
        });
    </script>
    
  <h2 id="timer-display" style="color: #00ff00;">計測中...</h2>
  

  <h1>HTTP/1.0 vs HTTP/1.1 実験場</h1>
  <h2>現在のモード: ${MODE}</h1>
  <p>24枚のタイルが一斉にダウンロードされる様子をF12で観察せよ</p>
  <div style="display: grid; grid-template-columns: repeat(6, 90px); gap: 10px; margin-top: 20px;">
    ${iframes}
  </div>
</body>
</html>`;
}