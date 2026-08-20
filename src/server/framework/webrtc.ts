import { Hono } from "hono";
import { serve, upgradeWebSocket } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { WebSocketServer } from "ws"; // シグナリングに活用する
import { ChatMessage } from "../type.js"
import { readFileSync } from "node:fs";

const app = new Hono();

app.get("/webrtc.html", (c) => {
  const html = readFileSync("./src/public/webrtc.html", "utf-8")
    .replaceAll("__TURN_USERNAME__", process.env.TURN_USERNAME ?? "")
    .replaceAll("__TURN_CREDENTIAL__", process.env.TURN_CREDENTIAL ?? "");
  return c.html(html);
});

app.use("/*", serveStatic({root: "./src/public"}));

const wsClients = new Set<any>(); // ⚠️anyでいいかなぁ...

app.get("/ws-signaling",
  upgradeWebSocket((c) => {
    return {
      onOpen(event, ws) {
        wsClients.add(ws);
        console.log(`[Signaling]ユーザが接続した 今の接続数${wsClients.size}`);
      },
      onMessage(event, ws) {
        console.log(`[Signaling]受診した生のデータ: `, event.data);
        // SDPやICE candidate, 他のクライアントとやりとりするので、ただ横流ししてあげる
        // 固定IPを提供するだけの場所
        const data = event.data as string;
        // すべての接続先にブロードキャストするよぉ
        for (const client of wsClients) { 
          //　⚠️⚠️⚠️ バグるから今回は全員には送らない！
          if (client === ws) continue;
          client.send(data);
        }
      },
      onClose(event, ws) {
        wsClients.delete(ws);
        console.log(`[Signaling]: クライアントが切断した ${wsClients.size}`);
      },
    }
  })
)

// 🧪🧪🧪 signalingをWSじゃなくて HTTPでもやってみよう!

const port = 3001;
const wss = new WebSocketServer({ noServer: true }); 
// noServerは,新しくTCP portを開かないAPI, portを開いてTCPサーバーを待ち受けるのはやらない
serve({
  fetch: app.fetch,
  port,
  hostname: '0.0.0.0',
  websocket: {server: wss } // 通常のhttpサーバに, 紐づける
});
