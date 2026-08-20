import * as http2 from "http2";
import * as fs from "fs";

const PORT = 8443;
const server = http2.createSecureServer({
    key: fs.readFileSync("key.pem"),
    cert: fs.readFileSync("cert.pem"),
});

//HTTP/2ではリクエストイベントではなく、streamイベントとして会話
server.on("stream", async (stream, headers)=>{
    // 東京-大阪間のRTTの20msほどの時間を追加する
    await new Promise(resolve => {setTimeout(resolve, 20)});

    const urlPath = headers[":path"];
    const method = headers[":method"];

    console.log(`HTTP/2 stream#${stream.id}: ${method} ${urlPath}`);

    if (urlPath === "/" || urlPath==="/index.html") {
        const html = getHtmlPayload();

        stream.respond({
            "content-type": "text/html; charset=utf-8",
            ":status": 200,
        });

        stream.end(html); // データを流してストリームを閉じる
    } else if (urlPath?.startsWith("/tile")) {
        setTimeout(()=>{
            const tileId = urlPath.split("?id=")[1] || "unknown";
            const responseBody = `Tile: ${tileId}`;
            stream.respond({
                "content-type": "text/plain; charset=utf-8",
                ":status": 200,
            });
            stream.end(responseBody);
            console.log(`ストリームID: #${stream.id}のデータ送信が完了した`);
        }, 200);
    } else {
        stream.respond({":status": 404,});
        stream.end("Not Found");
    }
});

server.listen(PORT, ()=>{
    console.log("HTTPS server listening");
});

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
  <h1>HTTP/2 マルチプレクシング（多重化）実験場</h1>
  <p>24枚のタイルが一斉にダウンロードされる様子をF12で観察せよ</p>
  <div style="display: grid; grid-template-columns: repeat(6, 90px); gap: 10px; margin-top: 20px;">
    ${iframes}
  </div>
</body>
</html>`;
}
